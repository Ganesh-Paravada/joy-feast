const mongoose = require("mongoose");
const Donation = require("../models/Donation");
const User = require("../models/User");
const Notification = require("../models/Notification");

const ensureDatabase = (res) => {
    if(mongoose.connection.readyState !== 1){
        res.status(503).json({
            message:"Database not connected. Check MONGO_URI in server/.env"
        });
        return false;
    }

    return true;
};

const getQuantityValue = (quantity) => {
    const match = String(quantity || "").match(/\d+/);
    return match ? Number(match[0]) : 0;
};

const populateDonation = (query) => query
    .populate("donor", "username email phone role donationsCount totalQuantity")
    .populate("requestedBy", "username email phone role");

const notifyUser = async (io, userId, notificationData) => {
    const notification = await Notification.create({
        user:userId,
        ...notificationData
    });

    io.to(String(userId)).emit("notification:new", notification);
    return notification;
};

const updateExpiredDonations = async () => {
    await Donation.updateMany(
        {
            status:"available",
            expiryDate:{ $lt:new Date() }
        },
        { status:"outdated" }
    );
};

const getDonations = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        await updateExpiredDonations();

        const {donorId, receiverId, status} = req.query;
        const filter = {};

        if(donorId) filter.donor = donorId;
        if(receiverId) filter.requestedBy = receiverId;
        if(status) filter.status = status;

        const donations = await populateDonation(Donation.find(filter))
            .sort({createdAt:-1});

        res.status(200).json({donations});
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

const createDonation = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        const {foodType, quantity, address, expiryDate, image} = req.body;
        const donorId = req.user._id;
        const donor = await User.findById(donorId);

        if(req.user.role !== "donor"){
            return res.status(403).json({message:"Only donors can share food"});
        }

        if(!donor){
            return res.status(404).json({message:"Donor not found"});
        }

        const donation = await Donation.create({
            donor:donorId,
            foodType,
            quantity,
            address,
            expiryDate,
            image
        });

        donor.donationsCount += 1;
        donor.totalQuantity += getQuantityValue(quantity);
        await donor.save();

        const populatedDonation = await populateDonation(Donation.findById(donation._id));
        const receivers = await User.find({role:"receiver"}).select("_id");

        req.io.emit("donation:created", populatedDonation);
        await Promise.all(receivers.map((receiver) => notifyUser(req.io, receiver._id, {
            donation:donation._id,
            title:"New Food Donation Available",
            message:`${donor.username} shared ${quantity} of ${foodType}`
        })));

        res.status(201).json({
            message:"Your food details have been shared successfully",
            donation:populatedDonation
        });
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

const requestDonation = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        const receiverId = req.user._id;
        const donation = await Donation.findById(req.params.id);
        const receiver = await User.findById(receiverId);

        if(!donation || !receiver){
            return res.status(404).json({message:"Donation or receiver not found"});
        }

        if(req.user.role !== "receiver"){
            return res.status(403).json({message:"Only receivers can request food"});
        }

        if(donation.status !== "available"){
            return res.status(400).json({message:"This donation is not available"});
        }

        if(String(donation.donor) === String(receiverId)){
            return res.status(400).json({message:"You cannot request your own donation"});
        }

        donation.status = "requested";
        donation.requestedBy = receiverId;
        donation.requestedDate = new Date();
        await donation.save();

        const populatedDonation = await populateDonation(Donation.findById(donation._id));

        req.io.emit("donation:updated", populatedDonation);
        await notifyUser(req.io, populatedDonation.donor._id, {
            donation:donation._id,
            title:"Food Request Received",
            message:`${receiver.username} requested your ${populatedDonation.foodType} donation`,
        });

        res.status(200).json({
            message:"Food request sent successfully",
            donation:populatedDonation
        });
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

const completeDonation = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        const donation = await Donation.findById(req.params.id);

        if(!donation){
            return res.status(404).json({message:"Donation not found"});
        }

        if(String(donation.donor) !== String(req.user._id)){
            return res.status(403).json({message:"Only the donor can complete this donation"});
        }

        donation.status = "completed";
        donation.completedDate = new Date();
        await donation.save();

        const populatedDonation = await populateDonation(Donation.findById(donation._id));

        req.io.emit("donation:updated", populatedDonation);
        if(populatedDonation.requestedBy){
            await notifyUser(req.io, populatedDonation.requestedBy._id, {
                donation:donation._id,
                title:"Donation Marked Received",
                message:`${populatedDonation.donor.username} marked your food request as received`,
            });
        }

        res.status(200).json({
            message:"Donation marked as received",
            donation:populatedDonation
        });
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

const cancelDonationRequest = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        const donation = await Donation.findById(req.params.id);

        if(!donation){
            return res.status(404).json({message:"Donation not found"});
        }

        if(String(donation.donor) !== String(req.user._id) && String(donation.requestedBy || "") !== String(req.user._id)){
            return res.status(403).json({message:"You cannot cancel this request"});
        }

        const previousReceiver = donation.requestedBy;
        donation.status = "available";
        donation.requestedBy = undefined;
        donation.requestedDate = undefined;
        await donation.save();

        const populatedDonation = await populateDonation(Donation.findById(donation._id));

        req.io.emit("donation:updated", populatedDonation);
        if(previousReceiver){
            await notifyUser(req.io, previousReceiver, {
                donation:donation._id,
                title:"Food Request Cancelled",
                message:`The request for ${populatedDonation.foodType} was cancelled`,
            });
        }

        res.status(200).json({
            message:"Food request cancelled",
            donation:populatedDonation
        });
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

const getStats = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        await updateExpiredDonations();

        const users = await User.find().select("-password");
        const completedDonations = await Donation.find({status:"completed"});
        const totalMeals = completedDonations.reduce((sum, donation) => sum + getQuantityValue(donation.quantity), 0);
        const topDonors = users
            .filter((user) => user.role === "donor")
            .sort((a, b) => (b.totalQuantity || 0) - (a.totalQuantity || 0))
            .slice(0, 3);

        res.status(200).json({
            totalMealsSaved:totalMeals,
            totalDonors:users.filter((user) => user.role === "donor").length,
            totalReceivers:users.filter((user) => user.role === "receiver").length,
            co2Reduced:totalMeals * 2.5,
            topDonors
        });
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

module.exports = {
    getDonations,
    createDonation,
    requestDonation,
    completeDonation,
    cancelDonationRequest,
    getStats
};

const mongoose = require("mongoose");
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

const getNotifications = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        const notifications = await Notification.find({user:req.user._id})
            .populate("donation")
            .sort({createdAt:-1})
            .limit(50);

        res.status(200).json({notifications});
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

const markNotificationsRead = async (req, res) => {
    try{
        if(!ensureDatabase(res)) return;

        await Notification.updateMany(
            {user:req.user._id, read:false},
            {read:true}
        );

        res.status(200).json({message:"Notifications marked as read"});
    }catch(error){
        res.status(500).json({message:error.message});
    }
};

module.exports = {
    getNotifications,
    markNotificationsRead
};

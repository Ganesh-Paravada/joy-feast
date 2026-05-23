const mongoose = require("mongoose");

const donationSchema = new mongoose.Schema({
    donor:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    foodType:{
        type:String,
        required:true
    },
    quantity:{
        type:String,
        required:true
    },
    address:{
        type:String,
        required:true
    },
    expiryDate:{
        type:Date,
        required:true
    },
    image:{
        type:String
    },
    status:{
        type:String,
        enum:["available", "requested", "completed", "cancelled", "outdated"],
        default:"available"
    },
    requestedBy:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    },
    requestedDate:{
        type:Date
    },
    completedDate:{
        type:Date
    }
}, {timestamps:true});

module.exports = mongoose.model("Donation", donationSchema);

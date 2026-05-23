
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({

    username:{
        type:String,
        required:true
    },

    email:{
        type:String,
        required:true,
        unique:true
    },

    password:{
        type:String,
        required:true
    },

    phone:{
        type:String
    },

    role:{
        type:String
    },

    donationsCount:{
        type:Number,
        default:0
    },

    totalQuantity:{
        type:Number,
        default:0
    },

    verified:{
        type:Boolean,
        default:true
    }

}, {timestamps:true});

module.exports = mongoose.model("User", userSchema);

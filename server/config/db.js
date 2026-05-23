
const mongoose = require("mongoose");

const connectDB = async () => {
    try{

        console.log("Connecting to MongoDB...");

        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 10000
        });

        console.log("MongoDB Connected");
        return true;

    }catch(error){

        console.log(`MongoDB connection failed: ${error.message}`);
        return false;
    }
};

module.exports = connectDB;

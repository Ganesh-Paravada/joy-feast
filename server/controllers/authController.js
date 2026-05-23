
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const sanitizeUser = (user) => {
    const userObject = user.toObject();
    delete userObject.password;
    return userObject;
};

const createToken = (userId) => jwt.sign(
    {id:userId},
    process.env.JWT_SECRET,
    {expiresIn:"7d"}
);

const registerUser = async (req, res) => {

    try{

        if(mongoose.connection.readyState !== 1){
            return res.status(503).json({
                message:"Database not connected. Check MONGO_URI in server/.env"
            });
        }

        const {username, email, password, phone, role} = req.body;

        const existingUser = await User.findOne({email});

        if(existingUser){
            return res.status(400).json({
                message:"User already exists"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await User.create({
            username,
            email,
            password: hashedPassword,
            phone,
            role
        });

        res.status(201).json({
            message:"User registered successfully",
            user:sanitizeUser(user),
            token:createToken(user._id)
        });

    }catch(error){

        res.status(500).json({
            message:error.message
        });
    }
};

const loginUser = async (req, res) => {

    try{

        if(mongoose.connection.readyState !== 1){
            return res.status(503).json({
                message:"Database not connected. Check MONGO_URI in server/.env"
            });
        }

        const {email, password} = req.body;
        const user = await User.findOne({email});

        if(!user){
            return res.status(401).json({
                message:"Invalid email or password"
            });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);

        if(!isPasswordValid){
            return res.status(401).json({
                message:"Invalid email or password"
            });
        }

        res.status(200).json({
            message:"Login successful",
            user:sanitizeUser(user),
            token:createToken(user._id)
        });

    }catch(error){

        res.status(500).json({
            message:error.message
        });
    }
};

const getProfile = async (req, res) => {
    res.status(200).json({
        user:req.user
    });
};

const getUsers = async (req, res) => {

    try{

        if(mongoose.connection.readyState !== 1){
            return res.status(503).json({
                message:"Database not connected. Check MONGO_URI in server/.env"
            });
        }

        const users = await User.find()
            .select("-password")
            .sort({createdAt: -1});

        res.status(200).json({
            users
        });

    }catch(error){

        res.status(500).json({
            message:error.message
        });
    }
};

module.exports = {
    registerUser,
    loginUser,
    getProfile,
    getUsers
};

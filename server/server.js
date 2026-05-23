
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");
const connectDB = require("./config/db");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors:{
        origin:"*"
    }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "client")));
app.use((req, res, next) => {
    req.io = io;
    next();
});

io.on("connection", (socket) => {
    socket.on("join", (userId) => {
        if(userId){
            socket.join(userId);
        }
    });
});

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/donations", require("./routes/donationRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "client", "index.html"));
});

app.get("/api/health", (req, res) => {
    res.status(200).json({
        status:"ok"
    });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
    const isDatabaseConnected = await connectDB();

    if(!isDatabaseConnected){
        console.log("Server starting without database. Fix MONGO_URI to enable registration.");
    }

    server.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
};

startServer();

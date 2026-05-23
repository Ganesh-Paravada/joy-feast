const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
    getDonations,
    createDonation,
    requestDonation,
    completeDonation,
    cancelDonationRequest,
    getStats
} = require("../controllers/donationController");

const router = express.Router();

router.get("/dashboard/stats", getStats);
router.get("/", protect, getDonations);
router.post("/", protect, createDonation);
router.patch("/:id/request", protect, requestDonation);
router.patch("/:id/complete", protect, completeDonation);
router.patch("/:id/cancel", protect, cancelDonationRequest);

module.exports = router;

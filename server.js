const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB connection
const mongoUrl = process.env.MONGO_URL || "mongodb://127.0.0.1:27017/st_jude_hospital";
mongoose
  .connect(mongoUrl)
  .then(() => {
    console.log("MongoDB connected successfully");
  })
  .catch((err) => {
    console.log("MongoDB connection failed:", err);
  });

// Schemas & Models
const loginAttemptSchema = new mongoose.Schema({
  email: { type: String, required: true },
  password: { type: String, required: true },
  role: { type: String, default: "Guest" },
  status: { type: String, enum: ["Success", "Failed"], required: true },
  timestamp: { type: Date, default: Date.now }
});

const LoginAttempt = mongoose.model("LoginAttempt", loginAttemptSchema);

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, default: "Patient" },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model("User", userSchema);

const appointmentSchema = new mongoose.Schema({
  firstName:  { type: String, required: true },
  lastName:   { type: String, required: true },
  email:      { type: String, required: true },
  phone:      { type: String, required: true },
  department: { type: String, required: true },
  doctor:     { type: String, default: "Any Available Doctor" },
  date:       { type: String, required: true },
  time:       { type: String, required: true },
  message:    { type: String, default: "" },
  status:     { type: String, enum: ["Pending", "Confirmed", "Cancelled"], default: "Pending" },
  createdAt:  { type: Date, default: Date.now }
});

const Appointment = mongoose.model("Appointment", appointmentSchema);

const contactMessageSchema = new mongoose.Schema({
  name:      { type: String, required: true },
  email:     { type: String, required: true },
  phone:     { type: String, default: "" },
  subject:   { type: String, required: true },
  message:   { type: String, required: true },
  status:    { type: String, enum: ["Unread", "Read", "Replied"], default: "Unread" },
  createdAt: { type: Date, default: Date.now }
});

const ContactMessage = mongoose.model("ContactMessage", contactMessageSchema);

// Demo Users matching the frontend
const DEMO_USERS = [
  { email: "admin@stjude.org",   password: "admin123",  role: "Administrator" },
  { email: "doctor@stjude.org",  password: "doctor123", role: "Physician" },
  { email: "patient@stjude.org", password: "patient123", role: "Patient" },
];

// Signup Endpoint
app.post("/api/signup", async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ success: false, message: "Name, email, and password are required" });
  }

  try {
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }

    const newUser = new User({
      name,
      email: email.toLowerCase(),
      password, // Stored as plain text for demonstration/Compass viewing
      role: "Patient"
    });
    await newUser.save();

    return res.status(201).json({ success: true, message: "Registration successful! You can now log in." });
  } catch (error) {
    console.error("Error during signup:", error);
    return res.status(500).json({ success: false, message: "Database error occurred during signup." });
  }
});

// Login Endpoint
app.post("/api/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required" });
  }

  let status = "Failed";
  let role = "Guest";
  let name = "";
  let isAuthorized = false;

  try {
    // 1. Check if user exists in registered database users
    let user = await User.findOne({ email: email.toLowerCase() });

    if (user) {
      if (user.password === password) {
        status = "Success";
        role = user.role;
        name = user.name;
        isAuthorized = true;
      } else {
        status = "Failed";
        role = user.role;
        isAuthorized = false;
      }
    } else {
      // 2. Check if email matches a demo account
      const match = DEMO_USERS.find(
        u => u.email.toLowerCase() === email.toLowerCase()
      );

      if (match) {
        if (match.password === password) {
          status = "Success";
          role = match.role;
          name = match.role; // e.g. "Administrator"
          isAuthorized = true;
        } else {
          status = "Failed";
          role = match.role;
          isAuthorized = false;
        }
      } else {
        // 3. Dynamic Registration
        const autoName = email.split("@")[0];
        const newRegisteredUser = new User({
          name: autoName,
          email: email.toLowerCase(),
          password: password,
          role: "Patient"
        });
        await newRegisteredUser.save();

        status = "Success";
        role = "Patient";
        name = autoName;
        isAuthorized = true;
      }
    }

    // Save login attempt to MongoDB for history tracking
    const attempt = new LoginAttempt({ email, password, role, status });
    await attempt.save();

    if (isAuthorized) {
      return res.status(200).json({
        success: true,
        message: "Login successful",
        user: { email, role, name }
      });
    } else {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password. Please check your credentials and try again."
      });
    }
  } catch (error) {
    console.error("Error during login validation:", error);
    return res.status(500).json({ success: false, message: "Database error occurred" });
  }
});

// Appointment Endpoint
app.post("/api/appointment", async (req, res) => {
  const { firstName, lastName, email, phone, department, doctor, date, time, message } = req.body;

  if (!firstName || !lastName || !email || !phone || !department || !date || !time) {
    return res.status(400).json({ success: false, message: "All required fields must be filled." });
  }

  try {
    const appt = new Appointment({
      firstName, lastName, email, phone,
      department,
      doctor: doctor || "Any Available Doctor",
      date, time,
      message: message || ""
    });
    await appt.save();
    return res.status(201).json({
      success: true,
      message: "Appointment request submitted successfully! We'll confirm within 2 business hours."
    });
  } catch (error) {
    console.error("Error saving appointment:", error);
    return res.status(500).json({ success: false, message: "Failed to save appointment. Please try again." });
  }
});

// Contact Message Endpoint
app.post("/api/contact", async (req, res) => {
  const { name, email, phone, subject, message } = req.body;

  if (!name || !email || !subject || !message) {
    return res.status(400).json({ success: false, message: "Name, email, subject and message are required." });
  }

  try {
    const msg = new ContactMessage({ name, email, phone: phone || "", subject, message });
    await msg.save();
    return res.status(201).json({
      success: true,
      message: "Your message has been received! We'll respond within 24 hours."
    });
  } catch (error) {
    console.error("Error saving contact message:", error);
    return res.status(500).json({ success: false, message: "Failed to send message. Please try again." });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});
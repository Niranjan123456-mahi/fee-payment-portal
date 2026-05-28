# Fee Payment Upload Portal

A professional Fee Payment Upload Portal built using Node.js, Express.js, HTML, CSS, JavaScript, and Multer.

This project helps students upload:
- College Fee Screenshot
- Exam Fee Screenshot
- Transaction ID

Mentors can:
- View all submissions
- Preview screenshots
- Download ZIP of screenshots
- Download Excel sheet of student details

---

# Features

## Student Side
- Upload Exam Fee Screenshot
- Upload College Fee Screenshot
- Enter:
  - Name
  - USN
  - Transaction ID
- Drag and Drop Upload Support
- Automatic screenshot naming using USN

---

## Mentor Side
- Secure Mentor Login
- View all student submissions
- Search by USN or Name
- Preview screenshots
- Download ZIP of screenshots
- Download Excel Sheet

---

# ZIP Structure

```bash
ZIP/
│
├── college-fee/
│   ├── 4VV22CS001.png
│   ├── 4VV22CS002.png
│
├── exam-fee/
│   ├── 4VV22CS001.png
│   ├── 4VV22CS002.png
```

---

# Tech Stack

- Node.js
- Express.js
- Multer
- HTML
- CSS
- JavaScript

---

# Folder Structure

```bash
fee-payment-portal/
│
├── data/
│   └── students.json
│
├── public/
│   ├── index.html
│   ├── student.html
│   ├── mentor-login.html
│   ├── admin.html
│   ├── style.css
│   └── script.js
│
├── uploads/
│   ├── college-fee/
│   └── exam-fee/
│
├── server.js
├── package.json
├── package-lock.json
└── .gitignore
```

---

# Installation

## Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/fee-payment-portal.git
```

## Open Project

```bash
cd fee-payment-portal
```

## Install Dependencies

```bash
npm install
```

---

# Run Project

```bash
node server.js
```

Open browser:

```bash
http://localhost:5000
```

---

# Mentor Login

## Username

```bash
mentor
```

## Password

```bash
mentor123
```

---

# Deployment

This project can be deployed on:
- Render
- Railway
- Vercel
- AWS
- Heroku

Recommended:
- Render.com

---

# Author

Developed by Niranjan K M

const express = require('express');
const multer = require('multer');
const session = require('express-session');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const ExcelJS = require('exceljs');

const app = express();
const PORT = process.env.PORT || 5000;

// Setup directories on startup
const uploadsDir = path.join(__dirname, 'uploads');
const tempDir = path.join(uploadsDir, 'temp');
const dataDir = path.join(__dirname, 'data');
const studentsFilePath = path.join(dataDir, 'students.json');

[uploadsDir, tempDir, dataDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

if (!fs.existsSync(studentsFilePath)) {
  fs.writeFileSync(studentsFilePath, '[]', 'utf8');
}

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session management
app.use(session({
  secret: 'college-fee-portal-secret-key-98765',
  resave: false,
  saveUninitialized: false,
  cookie: { 
    maxAge: 24 * 60 * 60 * 1000, // 1 day
    httpOnly: true
  }
}));

// Authentication middlewares
const requireAuth = (req, res, next) => {
  if (req.session && req.session.loggedIn) {
    next();
  } else {
    res.redirect('/mentor-login');
  }
};

const requireApiAuth = (req, res, next) => {
  if (req.session && req.session.loggedIn) {
    next();
  } else {
    res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
};

// Route security filter for static files
app.use((req, res, next) => {
  if (req.path === '/admin.html') {
    return res.redirect('/admin');
  }
  next();
});

// Serve static assets from public/
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer
const upload = multer({
  dest: tempDir,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png/;
    const mimetype = filetypes.test(file.mimetype);
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    
    if (mimetype && extname) {
      return cb(null, true);
    }
    cb(new Error('Invalid file type. Only JPEG, JPG, and PNG images are allowed!'));
  }
});

const uploadFields = upload.fields([
  { name: 'collegeFee', maxCount: 1 },
  { name: 'examFee', maxCount: 1 }
]);

// Helper function to delete temporary files
function cleanupFiles(files) {
  if (!files) return;
  Object.keys(files).forEach(key => {
    files[key].forEach(file => {
      if (fs.existsSync(file.path)) {
        try {
          fs.unlinkSync(file.path);
        } catch (e) {
          console.error('Error deleting temp file:', e);
        }
      }
    });
  });
}

// ---------------- HTML Page Routes ----------------

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/student', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'student.html'));
});

app.get('/mentor-login', (req, res) => {
  if (req.session.loggedIn) {
    return res.redirect('/admin');
  }
  res.sendFile(path.join(__dirname, 'public', 'mentor-login.html'));
});

app.get('/admin', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// ---------------- Backend Form Endpoints ----------------

// Mentor Login Endpoint
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  
  if (username === 'mentor' && password === 'mentor123') {
    req.session.loggedIn = true;
    res.json({ success: true, message: 'Logged in successfully' });
  } else {
    res.status(401).json({ success: false, error: 'Invalid username or password' });
  }
});

// Mentor Logout Endpoint
app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/mentor-login');
});

app.post('/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Student Form Submission Endpoint
app.post('/submit', (req, res) => {
  uploadFields(req, res, function (err) {
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ success: false, error: `Upload error: ${err.message}` });
    } else if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }

    const { name, usn, transactionId } = req.body;

    if (!name || !usn || !transactionId) {
      cleanupFiles(req.files);
      return res.status(400).json({ success: false, error: 'Name, USN, and Transaction ID are required fields.' });
    }

    const sanitizedUsn = usn.trim().toUpperCase().replace(/[^a-zA-Z0-9]/g, '');
    if (!sanitizedUsn) {
      cleanupFiles(req.files);
      return res.status(400).json({ success: false, error: 'Invalid USN provided.' });
    }

    if (!req.files || !req.files['collegeFee'] || !req.files['examFee']) {
      cleanupFiles(req.files);
      return res.status(400).json({ success: false, error: 'Both College Fee and Exam Fee screenshots are required.' });
    }

    try {
      const studentDir = path.join(uploadsDir, sanitizedUsn);
      if (!fs.existsSync(studentDir)) {
        fs.mkdirSync(studentDir, { recursive: true });
      }

      // Rename and move college fee file
      const collegeFile = req.files['collegeFee'][0];
      const collegeExt = path.extname(collegeFile.originalname).toLowerCase();
      const collegeFilename = `college${collegeExt}`;
      const collegeDest = path.join(studentDir, collegeFilename);
      fs.renameSync(collegeFile.path, collegeDest);

      // Rename and move exam fee file
      const examFile = req.files['examFee'][0];
      const examExt = path.extname(examFile.originalname).toLowerCase();
      const examFilename = `exam${examExt}`;
      const examDest = path.join(studentDir, examFilename);
      fs.renameSync(examFile.path, examDest);

      // Save record in JSON
      let students = [];
      if (fs.existsSync(studentsFilePath)) {
        const rawData = fs.readFileSync(studentsFilePath, 'utf8');
        try {
          students = JSON.parse(rawData);
        } catch (e) {
          students = [];
        }
      }

      const timestamp = new Date().toISOString();
      const newRecord = {
        name: name.trim(),
        usn: sanitizedUsn,
        transactionId: transactionId.trim(),
        collegeFeeFile: collegeFilename,
        examFeeFile: examFilename,
        uploadedAt: timestamp
      };

      const existingIndex = students.findIndex(s => s.usn === sanitizedUsn);
      if (existingIndex !== -1) {
        // Clean up previous files if different extensions were used
        const oldRecord = students[existingIndex];
        if (oldRecord.collegeFeeFile !== collegeFilename) {
          try { fs.unlinkSync(path.join(studentDir, oldRecord.collegeFeeFile)); } catch (e) {}
        }
        if (oldRecord.examFeeFile !== examFilename) {
          try { fs.unlinkSync(path.join(studentDir, oldRecord.examFeeFile)); } catch (e) {}
        }
        students[existingIndex] = newRecord;
      } else {
        students.push(newRecord);
      }

      fs.writeFileSync(studentsFilePath, JSON.stringify(students, null, 2), 'utf8');

      res.json({ success: true, message: 'Payment Details Submitted Successfully' });
    } catch (error) {
      cleanupFiles(req.files);
      console.error('Error processing upload:', error);
      res.status(500).json({ success: false, error: 'An error occurred while saving your submission. Please try again.' });
    }
  });
});

// ---------------- Admin API / Download Endpoints ----------------

// Get all uploaded records
app.get('/api/students', requireApiAuth, (req, res) => {
  try {
    if (fs.existsSync(studentsFilePath)) {
      const data = fs.readFileSync(studentsFilePath, 'utf8');
      res.json(JSON.parse(data));
    } else {
      res.json([]);
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to retrieve student data' });
  }
});

// View individual screenshot in browser (no download)
app.get('/api/view/:usn/:type', requireApiAuth, (req, res) => {
  const { usn, type } = req.params;
  const sanitizedUsn = usn.trim().toUpperCase().replace(/[^a-zA-Z0-9]/g, '');

  try {
    if (!fs.existsSync(studentsFilePath)) {
      return res.status(404).send('Student database not found.');
    }

    const students = JSON.parse(fs.readFileSync(studentsFilePath, 'utf8'));
    const student = students.find(s => s.usn === sanitizedUsn);

    if (!student) {
      return res.status(404).send('Student record not found.');
    }

    const isCollege = type === 'college';
    const filename = isCollege ? student.collegeFeeFile : student.examFeeFile;
    
    if (!filename) {
      return res.status(404).send('Request file does not exist.');
    }

    const filePath = path.join(uploadsDir, sanitizedUsn, filename);

    if (fs.existsSync(filePath)) {
      res.sendFile(path.resolve(filePath), (err) => {
        if (err) {
          console.error('Error viewing file:', err);
          if (!res.headersSent) {
            res.status(500).send('Error viewing file: ' + err.message);
          }
        }
      });
    } else {
      res.status(404).send('File not found on disk.');
    }
  } catch (error) {
    res.status(500).send('Error viewing file: ' + error.message);
  }
});

// Download all submissions as a single ZIP archive
app.get('/api/download-all', requireApiAuth, (req, res) => {
  try {
    if (!fs.existsSync(studentsFilePath)) {
      return res.status(404).send('No student records found.');
    }

    const students = JSON.parse(fs.readFileSync(studentsFilePath, 'utf8'));
    if (students.length === 0) {
      return res.status(404).send('No submissions available to download.');
    }

    const zip = new AdmZip();
    let filesAdded = 0;

    students.forEach(student => {
      const studentDir = path.join(uploadsDir, student.usn);
      
      const collegePath = path.join(studentDir, student.collegeFeeFile);
      if (fs.existsSync(collegePath)) {
        const fileContent = fs.readFileSync(collegePath);
        const entryName = `college-fee/${student.usn}${path.extname(student.collegeFeeFile)}`;
        zip.addFile(entryName, fileContent);
        filesAdded++;
      }

      const examPath = path.join(studentDir, student.examFeeFile);
      if (fs.existsSync(examPath)) {
        const fileContent = fs.readFileSync(examPath);
        const entryName = `exam-fee/${student.usn}${path.extname(student.examFeeFile)}`;
        zip.addFile(entryName, fileContent);
        filesAdded++;
      }
    });

    if (filesAdded === 0) {
      return res.status(404).send('No files found on disk to package.');
    }

    const zipBuffer = zip.toBuffer();
    
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename=all_student_payments.zip');
    res.send(zipBuffer);
  } catch (error) {
    console.error('Error creating ZIP:', error);
    res.status(500).send('Error creating ZIP: ' + error.message);
  }
});

// Download student data as Excel file (Name, USN, Transaction ID only)
app.get('/api/download-excel', requireApiAuth, async (req, res) => {
  try {
    if (!fs.existsSync(studentsFilePath)) {
      return res.status(404).send('No student records found.');
    }

    const students = JSON.parse(fs.readFileSync(studentsFilePath, 'utf8'));
    if (students.length === 0) {
      return res.status(404).send('No submissions available to export.');
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Fee Payment Portal';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Fee Submissions');

    // Define columns — only Name, USN, Transaction ID
    sheet.columns = [
      { header: 'Name',           key: 'name',          width: 25 },
      { header: 'USN',            key: 'usn',           width: 20 },
      { header: 'Transaction ID', key: 'transactionId', width: 25 },
    ];

    // Style the header row
    sheet.getRow(1).eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF0F172A' }
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top:    { style: 'thin' },
        left:   { style: 'thin' },
        bottom: { style: 'thin' },
        right:  { style: 'thin' }
      };
    });
    sheet.getRow(1).height = 22;

    // Add student data rows
    students.forEach((student, i) => {
      const row = sheet.addRow({
        name:          student.name,
        usn:           student.usn,
        transactionId: student.transactionId
      });

      // Alternate row shading
      const bgColor = i % 2 === 0 ? 'FFF8FAFC' : 'FFE2E8F0';
      row.eachCell(cell => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: bgColor }
        };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
        cell.border = {
          top:    { style: 'thin', color: { argb: 'FFD1D5DB' } },
          left:   { style: 'thin', color: { argb: 'FFD1D5DB' } },
          bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
          right:  { style: 'thin', color: { argb: 'FFD1D5DB' } }
        };
      });
      row.height = 18;
    });

    // Stream Excel buffer to response
    const filename = `fee_submissions_${new Date().toISOString().slice(0,10)}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Error generating Excel:', error);
    res.status(500).send('Error generating Excel file: ' + error.message);
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});

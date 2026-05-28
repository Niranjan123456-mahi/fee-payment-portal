// Client-side script for Fee Payment Portal

// Keep track of uploaded files (handles drag & drop and manual selection robustly)
const uploadedFiles = {
  collegeFee: null,
  examFee: null
};

document.addEventListener('DOMContentLoaded', () => {
  initToasts();
  initDropzones();
  initStudentForm();
  initLoginForm();
  initDashboard();
});

// ---------------- TOAST SYSTEM ----------------

let toastContainer;

function initToasts() {
  toastContainer = document.querySelector('.toast-container');
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);
  }
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  // Icon select based on type
  const icon = type === 'success' ? '✓' : '✗';
  
  toast.innerHTML = `
    <span class="toast-icon" style="font-weight: bold; font-size: 1.15rem;">${icon}</span>
    <span class="toast-message">${message}</span>
    <button class="toast-close">×</button>
  `;
  
  toastContainer.appendChild(toast);
  
  // Close button functionality
  toast.querySelector('.toast-close').addEventListener('click', () => {
    toast.remove();
  });
  
  // Auto-remove after 4 seconds
  setTimeout(() => {
    if (toast.parentNode) {
      toast.style.animation = 'slideIn 0.3s reverse forwards ease';
      setTimeout(() => toast.remove(), 300);
    }
  }, 4000);
}

// ---------------- FILE UPLOAD DROPZONES ----------------

function initDropzones() {
  const dropzones = document.querySelectorAll('.dropzone-container');
  
  dropzones.forEach(zone => {
    const input = zone.querySelector('.file-input');
    const previewContainer = zone.querySelector('.preview-container');
    const previewImg = zone.querySelector('.preview-image');
    const previewName = zone.querySelector('.preview-name');
    const removeBtn = zone.querySelector('.btn-remove-file');
    
    if (!input) return;

    // Handle drag and drop states
    ['dragenter', 'dragover'].forEach(eventName => {
      zone.addEventListener(eventName, (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
      }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      zone.addEventListener(eventName, (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
      }, false);
    });

    zone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const files = dt.files;
      if (files.length) {
        // Store file in our robust memory state
        const fileId = input.id;
        uploadedFiles[fileId] = files[0];

        // Use DataTransfer to properly set input.files
        try {
          const container = new DataTransfer();
          container.items.add(files[0]);
          input.files = container.files;
        } catch (err) {
          console.warn('DataTransfer fallback used:', err);
          input.files = files;
        }
        
        // Handle file processing and validation
        handleFileChange(files[0], previewContainer, previewImg, previewName, input);
        
        // Dispatch change event
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    input.addEventListener('change', (e) => {
      if (input.files.length) {
        const fileId = input.id;
        uploadedFiles[fileId] = input.files[0];
        handleFileChange(input.files[0], previewContainer, previewImg, previewName, input);
      }
    });

    if (removeBtn) {
      removeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        input.value = '';
        const fileId = input.id;
        uploadedFiles[fileId] = null;
        previewContainer.style.display = 'none';
      });
    }
  });
}

function handleFileChange(file, container, img, nameEl, input) {
  // Robust validation supporting JPEG, JPG, PNG, and WEBP
  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
  const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  
  const fileExtension = file.name ? file.name.substring(file.name.lastIndexOf('.')).toLowerCase() : '';
  const isValid = allowedMimeTypes.includes(file.type) || allowedExtensions.includes(fileExtension);

  if (!isValid) {
    showToast('Invalid file type! Only JPG, JPEG, PNG, and WEBP images are allowed.', 'error');
    if (input) {
      input.value = '';
      const fileId = input.id;
      uploadedFiles[fileId] = null;
    }
    if (container) container.style.display = 'none';
    return false;
  }

  // Display preview
  nameEl.textContent = file.name;
  const reader = new FileReader();
  reader.onload = (e) => {
    img.src = e.target.result;
    container.style.display = 'flex';
  };
  reader.readAsDataURL(file);
  return true;
}

// ---------------- STUDENT SUBMISSION FORM ----------------

function initStudentForm() {
  const form = document.getElementById('studentUploadForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('name').value.trim();
    const usn = document.getElementById('usn').value.trim();
    const transactionId = document.getElementById('transactionId').value.trim();
    
    // Check both standard files list and our robust memory state
    const collegeFee = document.getElementById('collegeFee').files[0] || uploadedFiles.collegeFee;
    const examFee = document.getElementById('examFee').files[0] || uploadedFiles.examFee;

    // Frontend validations
    if (!name || !usn || !transactionId) {
      showToast('Please fill in all text fields (Name, USN, Transaction ID).', 'error');
      return;
    }

    if (!collegeFee || !examFee) {
      showToast('Please upload both College Fee and Exam Fee payment screenshots.', 'error');
      return;
    }

    // Prepare form data
    const formData = new FormData();
    formData.append('name', name);
    formData.append('usn', usn);
    formData.append('transactionId', transactionId);
    formData.append('collegeFee', collegeFee);
    formData.append('examFee', examFee);

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    
    // Set loading state
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Submitting Details...';

    try {
      const response = await fetch('/submit', {
        method: 'POST',
        body: formData
      });

      const result = await response.json();

      if (response.ok && result.success) {
        showToast('Payment Details Submitted Successfully!', 'success');
        form.reset();
        
        // Reset state and file previews
        uploadedFiles.collegeFee = null;
        uploadedFiles.examFee = null;
        document.querySelectorAll('.preview-container').forEach(c => c.style.display = 'none');
      } else {
        showToast(result.error || 'Submission failed. Please try again.', 'error');
      }
    } catch (error) {
      console.error('Error submitting form:', error);
      showToast('An error occurred during submission. Check server connection.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }
  });
}

// ---------------- MENTOR LOGIN FORM ----------------

function initLoginForm() {
  const form = document.getElementById('mentorLoginForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    if (!username || !password) {
      showToast('Username and password are required.', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Logging in...';

    try {
      const response = await fetch('/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password })
      });

      const result = await response.json();

      if (response.ok && result.success) {
        showToast('Logged in successfully! Redirecting...', 'success');
        setTimeout(() => {
          window.location.href = '/admin';
        }, 800);
      } else {
        showToast(result.error || 'Invalid credentials.', 'error');
      }
    } catch (error) {
      console.error('Error logging in:', error);
      showToast('An error occurred. Check server connection.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }
  });
}

// ---------------- MENTOR DASHBOARD ----------------

let studentsData = [];

async function initDashboard() {
  const tableBody = document.getElementById('studentsTableBody');
  if (!tableBody) return; // Not on dashboard page

  const searchInput = document.getElementById('searchInput');
  const totalCountEl = document.getElementById('totalCount');

  // Load initial student records
  await loadStudentsData(tableBody, totalCountEl);

  // Set up search filter
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      filterAndRenderTable(query, tableBody);
    });
  }

  // Logout button (if any specific API logout is needed)
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        const response = await fetch('/logout', { method: 'POST' });
        if (response.ok) {
          window.location.href = '/mentor-login';
        }
      } catch (error) {
        window.location.href = '/logout'; // fallback to GET redirect
      }
    });
  }
}

async function loadStudentsData(tableBody, totalCountEl) {
  tableBody.innerHTML = `
    <tr>
      <td colspan="5" style="text-align: center; padding: 2rem;">
        <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; color: var(--text-secondary);">
          <div class="spinner" style="border-top-color: var(--accent-gold); width: 1.5rem; height: 1.5rem;"></div>
          Loading student submissions...
        </div>
      </td>
    </tr>
  `;

  try {
    const response = await fetch('/api/students');
    if (!response.ok) {
      throw new Error('Failed to fetch data');
    }
    
    studentsData = await response.json();
    
    // Sort students by latest submission
    studentsData.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));

    if (totalCountEl) {
      totalCountEl.textContent = `${studentsData.length} / 25`;
    }

    renderTableRows(studentsData, tableBody);
  } catch (error) {
    console.error('Error loading students:', error);
    tableBody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: 2rem; color: var(--danger);">
          Failed to load student submissions. Please try again.
        </td>
      </tr>
    `;
    showToast('Failed to load dashboard data.', 'error');
  }
}

function renderTableRows(data, tableBody) {
  if (data.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="5" class="empty-table-state">
          <div class="empty-table-icon">📄</div>
          <p>No student submissions found.</p>
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = '';
  data.forEach((student, index) => {
    const tr = document.createElement('tr');
    
    // Format timestamp
    const dateStr = student.uploadedAt ? new Date(student.uploadedAt).toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }) : 'N/A';

    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>
        <div class="student-info-cell">
          <span class="student-name">${escapeHTML(student.name)}</span>
          <span class="student-usn">${escapeHTML(student.usn)}</span>
        </div>
      </td>
      <td>
        <span class="txn-badge">${escapeHTML(student.transactionId)}</span>
      </td>
      <td class="date-text">${dateStr}</td>
      <td>
        <a href="/api/view/${student.usn}/college" target="_blank" class="btn-table-download" title="View College Receipt">
          View Screenshot
        </a>
      </td>
      <td>
        <a href="/api/view/${student.usn}/exam" target="_blank" class="btn-table-download" title="View Exam Receipt">
          View Screenshot
        </a>
      </td>
    `;
    tableBody.appendChild(tr);
  });
}

function filterAndRenderTable(query, tableBody) {
  if (!query) {
    renderTableRows(studentsData, tableBody);
    return;
  }

  const filtered = studentsData.filter(student => 
    student.name.toLowerCase().includes(query) || 
    student.usn.toLowerCase().includes(query)
  );

  renderTableRows(filtered, tableBody);
}

// Utility to escape HTML and prevent XSS
function escapeHTML(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Adding dynamic spin styling elements
const style = document.createElement('style');
style.innerHTML = `
  .spinner {
    display: inline-block;
    width: 1rem;
    height: 1rem;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-radius: 50%;
    border-top-color: currentColor;
    animation: spin 0.8s linear infinite;
    vertical-align: middle;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;
document.head.appendChild(style);

/**
 * Rezlie Chrome Extension - Popup Controller
 * 
 * This file manages the popup interface for the Rezlie Chrome extension.
 * It handles job description scraping, resume management, authentication,
 * and PDF generation in an object-oriented manner.
 * 
 * @author Rezlie Team
 * @version 2.0.0
 */

// ============================================================================
// GLOBAL VARIABLES
// ============================================================================

/** @type {RezlieAuth|null} Authentication instance */
let auth = null;

/** @type {ResumeManager} Resume management instance */
let resumeManager = null;

/** @type {JobScraper} Job scraping instance */
let jobScraper = null;

/** @type {UI} User interface instance */
let ui = null;

// ============================================================================
// MAIN APPLICATION CLASS
// ============================================================================

/**
 * Main application controller for the Rezlie popup
 */
class RezlieApp {
  constructor() {
    this.initialized = false;
    this.config = {
      PDF_SERVICE_URL: 'https://pdf-service2-5xlwxkuud-avidshotzs-projects.vercel.app/api/success',
      SUPPORTED_FILE_TYPES: [
        'application/pdf',
        'text/plain',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/msword'
      ],
      JOB_SITES: [
        'linkedin.com/jobs',
        'indeed.com',
        'glassdoor.com',
        'ziprecruiter.com',
        'monster.com',
        'careerbuilder.com',
        'simplyhired.com',
        'dice.com',
        'angel.co',
        'stackoverflow.com/jobs',
        'github.com/jobs',
        'remote.co',
        'weworkremotely.com'
      ]
    };
  }

  /**
   * Initialize the application
   */
  async init() {
    try {
      console.log('🚀 Initializing Rezlie App...');
      
      // Initialize core components
      this.ui = new UI();
      this.resumeManager = new ResumeManager();
      this.jobScraper = new JobScraper();
      
      // Initialize authentication
      await this.initAuth();
      
      // Load saved data
      await this.loadSavedData();
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Initialize UI
      this.ui.init();
      
      this.initialized = true;
      console.log('✅ Rezlie App initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize Rezlie App:', error);
    }
  }

  /**
   * Initialize authentication
   */
  async initAuth() {
    try {
      console.log('🔐 Initializing authentication...');
      const { RezlieAuth } = await import('./auth.js');
      auth = new RezlieAuth();
      await this.ui.updateAuthUI();
      console.log('✅ Authentication initialized');
    } catch (error) {
      console.error('❌ Authentication initialization failed:', error);
    }
  }

  /**
   * Load saved data from storage
   */
  async loadSavedData() {
    try {
      console.log('📦 Loading saved data...');
      
      const result = await chrome.storage.local.get([
        'jobText', 'jobTitle', 'credits', 'barbieMode', 
        'supabase_session', 'userResumes', 'selectedResumeId'
      ]);
      
      console.log('📦 Storage result:', {
        hasJobText: !!result.jobText,
        jobTextLength: result.jobText ? result.jobText.length : 0,
        hasJobTitle: !!result.jobTitle,
        hasCredits: !!result.credits,
        hasBarbieMode: !!result.barbieMode,
        hasUserResumes: !!result.userResumes,
        hasSelectedResumeId: !!result.selectedResumeId
      });
      
      // Load job description
      if (result.jobText) {
        console.log('📝 Loading saved job description:', result.jobText.substring(0, 100) + '...');
        this.ui.setJobDescription(result.jobText);
      } else {
        console.log('📝 No saved job description found');
      }
      
      // Load job title
      if (result.jobTitle) {
        this.ui.setJobTitle(result.jobTitle);
      }
      
      // Load barbie mode
      if (result.barbieMode) {
        this.ui.setBarbieMode(true);
      }
      
      // Load resume data
      if (result.userResumes) {
        this.resumeManager.loadResumes(result.userResumes, result.selectedResumeId);
      }
      
      console.log('✅ Saved data loaded');
      
    } catch (error) {
      console.error('❌ Failed to load saved data:', error);
    }
  }

  /**
   * Setup all event listeners
   */
  setupEventListeners() {
    console.log('🔗 Setting up event listeners...');
    
    // File upload
    this.setupFileUpload();
    
    // Job description textarea
    this.setupJobDescriptionTextarea();
    
    // Buttons
    this.setupButtons();
    
    // Authentication
    this.setupAuthEventListeners();
    
    console.log('✅ Event listeners setup complete');
  }

  /**
   * Setup file upload functionality
   */
  setupFileUpload() {
    const fileInput = document.getElementById('resumeFile');
    if (!fileInput) return;

    fileInput.addEventListener('change', async (event) => {
      const file = event.target.files[0];
      if (file) {
        console.log('📄 File selected:', {
          name: file.name,
          size: file.size,
          type: file.type
        });
        
        try {
          await this.resumeManager.addResume(file);
          console.log('✅ Resume uploaded and content read successfully');
        } catch (error) {
          console.error('❌ Error uploading resume:', error);
          alert('Error uploading resume: ' + error.message);
        }
        event.target.value = ''; // Clear input
      }
    });
  }

  /**
   * Setup job description textarea functionality
   */
  setupJobDescriptionTextarea() {
    const textarea = document.getElementById('jobDesc');
    if (!textarea) return;

    // Update character count and status
    textarea.addEventListener('input', () => {
      this.ui.updateTextBoxInfo();
      this.ui.checkButtonShinyStatus();
    });

    // Handle paste events
    textarea.addEventListener('paste', () => {
      setTimeout(() => {
        this.ui.handleManualInput();
      }, 100);
    });
  }

  /**
   * Setup button event listeners
   */
  setupButtons() {
    // Create Resume button
    const createResumeBtn = document.getElementById('createResumeBtn');
    if (createResumeBtn) {
      createResumeBtn.addEventListener('click', () => this.handleCreateResume());
    }

    // Scrape Again button
    const scrapeAgainBtn = document.getElementById('scrapeAgainBtn');
    if (scrapeAgainBtn) {
      scrapeAgainBtn.addEventListener('click', () => this.handleScrapeAgain());
    }

    // Manual Input button
    const manualInputBtn = document.getElementById('manualInputBtn');
    if (manualInputBtn) {
      manualInputBtn.addEventListener('click', () => this.handleManualInput());
    }

    // Barbie Mode button
    const barbieModeBtn = document.getElementById('barbieModeBtn');
    if (barbieModeBtn) {
      barbieModeBtn.addEventListener('click', () => this.ui.toggleBarbieMode());
    }

    // Refill Credits button
    const refillCreditsBtn = document.getElementById('refillCreditsBtn');
    if (refillCreditsBtn) {
      refillCreditsBtn.addEventListener('click', () => this.handleRefillCredits());
    }
  }

  /**
   * Setup authentication event listeners
   */
  setupAuthEventListeners() {
    const loginBtn = document.getElementById('loginBtn');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => this.ui.handleAuthButtonClick());
    }

    // Close auth button
    const closeAuthBtn = document.getElementById('closeAuthBtn');
    if (closeAuthBtn) {
      closeAuthBtn.addEventListener('click', () => this.ui.closeAuthSection());
    }

    // Sign In button
    const signInBtn = document.getElementById('signInBtn');
    if (signInBtn) {
      signInBtn.addEventListener('click', () => this.handleSignIn());
    }

    // Sign Up button
    const signUpBtn = document.getElementById('signUpBtn');
    if (signUpBtn) {
      signUpBtn.addEventListener('click', () => this.handleSignUp());
    }

    // Auth tabs
    const signInTab = document.getElementById('signInTab');
    const signUpTab = document.getElementById('signUpTab');
    if (signInTab) {
      signInTab.addEventListener('click', () => this.ui.switchToSignIn());
    }
    if (signUpTab) {
      signUpTab.addEventListener('click', () => this.ui.switchToSignUp());
    }
  }

  /**
   * Handle create resume button click
   */
  async handleCreateResume() {
    try {
      console.log('🎯 Create Resume button clicked');
      
      const jobDescription = this.ui.getJobDescription();
      if (!jobDescription || jobDescription.trim().length === 0) {
        this.ui.showError('No job description found. Please enter a job description or scrape one from a job posting.');
        return;
      }

      const selectedResume = this.resumeManager.getSelectedResume();
      if (!selectedResume) {
        this.ui.showError('No resume uploaded! Please upload your resume first by clicking the "+" button in the Resume Management section, then try again.');
        return;
      }

      // Show loading state
      this.ui.showLoading('Generating tailored resume and cover letter...');

      // Generate resume and cover letter
      const result = await this.generateTailoredResume(jobDescription, selectedResume);
      
      if (result.success) {
        this.ui.showSuccess('Resume and cover letter generated and downloaded successfully! Check your downloads folder.');
        
        // Update credits display if rate limit info is available
        if (result.rateLimit) {
          console.log('💰 Updated credits:', result.rateLimit.remaining);
          // The UI will update credits display on next refresh
        }
      } else {
        if (result.requiresAuth) {
          this.ui.showError('Please sign in to generate resumes. Click "Get Hired" to sign in.');
        } else if (result.requiresUpgrade) {
          this.ui.showError('You have exceeded your monthly limit. Please upgrade your account for unlimited resumes.');
        } else {
          this.ui.showError(result.error || 'Failed to generate resume and cover letter.');
        }
      }

    } catch (error) {
      console.error('❌ Error creating resume:', error);
      this.ui.showError('An error occurred while generating your resume. Please try again.');
    }
  }

  /**
   * Handle scrape again button click
   */
  async handleScrapeAgain() {
    try {
      console.log('🔄 Scrape Again button clicked');
      
      const isJobSite = this.jobScraper.isJobSite();
      if (!isJobSite) {
        this.ui.showError('This page doesn\'t appear to be a job posting. Please navigate to a job listing page and try again.');
        return;
      }

      this.ui.showLoading('Scraping job description...');
      const result = await this.jobScraper.scrapeJobDescription();
      
      if (result.success) {
        this.ui.setJobDescription(result.jobDescription);
        this.ui.setJobTitle(result.jobTitle);
        this.ui.showSuccess(`Job description scraped successfully: ${result.jobTitle}`);
      } else {
        this.ui.showError(result.error || 'Failed to scrape job description. Try using manual input instead.');
      }

    } catch (error) {
      console.error('❌ Error scraping job description:', error);
      this.ui.showError('An error occurred while scraping. Please try manual input.');
    }
  }

  /**
   * Handle manual input button click
   */
  handleManualInput() {
    console.log('✏️ Manual input button clicked');
    this.ui.focusJobDescriptionTextarea();
    this.ui.showInfo('Manual mode - paste job description');
  }

  /**
   * Handle refill credits button click
   */
  async handleRefillCredits() {
    try {
      this.ui.showLoading('Refilling credits...');
      await this.ui.updateCreditsDisplay();
      this.ui.showSuccess('Credits refilled successfully!');
    } catch (error) {
      console.error('❌ Error refilling credits:', error);
      this.ui.showError('Failed to refill credits. Please try again.');
    }
  }

  /**
   * Handle sign in
   */
  async handleSignIn() {
    try {
      const email = document.getElementById('signInEmail')?.value;
      const password = document.getElementById('signInPassword')?.value;

      if (!email || !password) {
        this.ui.showAuthMessage('Please enter both email and password', 'error');
        return;
      }

      this.ui.showLoading('Signing in...');
      const result = await auth.signIn(email, password);
      
      this.ui.showAuthMessage('Successfully signed in!', 'success');
      setTimeout(() => {
        this.ui.closeAuthSection();
        this.ui.updateAuthUI();
      }, 1500);

    } catch (error) {
      console.error('❌ Sign in error:', error);
      this.ui.showAuthMessage(error.message || 'Sign in failed', 'error');
    }
  }

  /**
   * Handle sign up
   */
  async handleSignUp() {
    try {
      const email = document.getElementById('signUpEmail')?.value;
      const password = document.getElementById('signUpPassword')?.value;

      if (!email || !password) {
        this.ui.showAuthMessage('Please enter both email and password', 'error');
        return;
      }

      if (password.length < 6) {
        this.ui.showAuthMessage('Password must be at least 6 characters', 'error');
        return;
      }

      this.ui.showLoading('Signing up...');
      const result = await auth.signUp(email, password);
      
      if (result.requiresEmailConfirmation) {
        this.ui.showAuthMessage('Please check your email to verify your account before signing in.', 'success');
      } else {
        this.ui.showAuthMessage('Successfully signed up and signed in!', 'success');
        setTimeout(() => {
          this.ui.closeAuthSection();
          this.ui.updateAuthUI();
        }, 1500);
      }

    } catch (error) {
      console.error('❌ Sign up error:', error);
      this.ui.showAuthMessage(error.message || 'Sign up failed', 'error');
    }
  }

  /**
   * Generate tailored resume and cover letter
   */
  async generateTailoredResume(jobDescription, resume) {
    try {
      console.log('🎯 Generating tailored resume and cover letter...');
      
      // Get current tab info for file naming
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabTitle = tab?.title || 'Job Posting';
      
      // Prepare request data
      const requestData = {
        jobDescription: jobDescription,
        resumeId: resume.id,
        userId: auth?.getCurrentUser()?.id || 'demo-user',
        fullExperience: resume.content || 'No resume content provided',
        resumeName: resume.name,
        tabTitle: tabTitle,
        previousResume: null, // Could be enhanced to include previous resume
        resumeHistory: [] // Could be enhanced to include resume history
      };

      console.log('📤 Resume content being sent to AI:', {
        resumeId: resume.id,
        resumeName: resume.name,
        contentLength: resume.content ? resume.content.length : 0,
        contentPreview: resume.content ? resume.content.substring(0, 200) + '...' : 'No content',
        hasContent: !!resume.content
      });
      
      if (!resume.content) {
        console.error('❌ CRITICAL: Resume has no content! This will cause blank PDFs.');
        
        // Test PDF generation with a simple template to verify the process works
        console.log('🧪 Testing PDF generation with simple template...');
        const testHTML = `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; margin: 20px; }
              h1 { color: #333; }
              p { line-height: 1.6; }
            </style>
          </head>
          <body>
            <h1>Test Resume</h1>
            <p>This is a test to verify PDF generation works.</p>
            <p>If you see this in a PDF, the generation process is working.</p>
          </body>
          </html>
        `;
        
        try {
          const testPDF = await this.generatePDFFromHTML(testHTML, {
            filename: 'test.pdf',
            orientation: 'portrait',
            pageSize: 'a4'
          });
          console.log('✅ Test PDF generation successful - PDF process is working');
        } catch (error) {
          console.error('❌ Test PDF generation failed:', error);
        }
      }

      console.log('📤 Sending request to API...');
      
      console.log('📤 Making API request to Supabase...');
      
      // Call the Supabase Edge Function with timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout
      
      let response;
      try {
        response = await fetch('https://sdlmyaffbnjkmzwpdwqp.supabase.co/functions/v1/tailor-resume', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${await auth?.getAccessToken() || ''}`
          },
          body: JSON.stringify(requestData),
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        console.log('📤 API response received, status:', response.status);
      } catch (error) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
          throw new Error('API request timed out after 60 seconds');
        }
        throw error;
      }

      if (!response.ok) {
        const errorData = await response.json();
        console.error('❌ API Error:', errorData);
        
        if (response.status === 401) {
          return {
            success: false,
            error: 'Authentication required. Please sign in to generate resumes.',
            requiresAuth: true
          };
        } else if (response.status === 429) {
          return {
            success: false,
            error: errorData.message || 'You have exceeded your monthly limit. Please upgrade your account.',
            requiresUpgrade: true
          };
        } else {
          return {
            success: false,
            error: errorData.error || 'Failed to generate resume. Please try again.'
          };
        }
      }

      let result;
      try {
        result = await response.json();
        console.log('✅ API Response received:', result);
      } catch (error) {
        console.error('❌ Error parsing API response:', error);
        throw new Error('Failed to parse API response: ' + error.message);
      }

      console.log('📊 API Response Analysis:');
      console.log('📊 Success:', result.success);
      console.log('📊 Has resumeHTML:', !!result.resumeHTML);
      console.log('📊 Has coverLetterHTML:', !!result.coverLetterHTML);
      console.log('📊 Resume HTML length:', result.resumeHTML?.length || 0);
      console.log('📊 Cover letter HTML length:', result.coverLetterHTML?.length || 0);
      
      if (result.success && result.resumeHTML && result.coverLetterHTML) {
        // Generate PDFs
        console.log('📄 Starting PDF generation for resume...');
        console.log('📄 Resume HTML length:', result.resumeHTML?.length || 0);
        console.log('📄 Resume filename:', result.resumeFileName || 'Resume.pdf');
        
        let resumePDF;
        try {
          resumePDF = await this.generatePDFFromHTML(result.resumeHTML, {
            filename: result.resumeFileName || 'Resume.pdf',
            orientation: 'portrait',
            pageSize: 'a4'
          });
          console.log('✅ Resume PDF generated successfully');
        } catch (error) {
          console.error('❌ Resume PDF generation failed:', error);
          throw error;
        }

        console.log('📄 Starting PDF generation for cover letter...');
        console.log('📄 Cover letter HTML length:', result.coverLetterHTML?.length || 0);
        console.log('📄 Cover letter filename:', result.coverLetterFileName || 'CoverLetter.pdf');
        
        let coverLetterPDF;
        try {
          coverLetterPDF = await this.generatePDFFromHTML(result.coverLetterHTML, {
            filename: result.coverLetterFileName || 'CoverLetter.pdf',
            orientation: 'portrait',
            pageSize: 'a4'
          });
          console.log('✅ Cover letter PDF generated successfully');
        } catch (error) {
          console.error('❌ Cover letter PDF generation failed:', error);
          throw error;
        }

        return {
          success: true,
          resume: result.resumeContent,
          coverLetter: result.coverLetterContent,
          resumePDF: resumePDF,
          coverLetterPDF: coverLetterPDF,
          rateLimit: result.rateLimit
        };
      } else {
        return {
          success: false,
          error: 'Invalid response from server'
        };
      }

    } catch (error) {
      console.error('❌ Error generating tailored resume:', error);
      return {
        success: false,
        error: error.message || 'Network error. Please check your connection and try again.'
      };
    }
  }

  /**
   * Generate PDF from HTML using html2canvas and jsPDF
   */
  async generatePDFFromHTML(html, settings) {
    return new Promise((resolve, reject) => {
      try {
        console.log('📄 Generating PDF from HTML...');
        console.log('📄 HTML Content for PDF Generation:');
        console.log('='.repeat(50));
        console.log(html);
        console.log('='.repeat(50));
        console.log(`📄 HTML Length: ${html.length} characters`);
        console.log(`📄 Filename: ${settings.filename}`);
        
        // Create a temporary div to render the HTML
        const tempDiv = document.createElement('div');
        tempDiv.style.position = 'absolute';
        tempDiv.style.left = '-9999px';
        tempDiv.style.top = '-9999px';
        tempDiv.style.width = '800px';
        tempDiv.style.backgroundColor = 'white';
        tempDiv.style.padding = '20px';
        tempDiv.innerHTML = html;
        document.body.appendChild(tempDiv);
        
        // Load html2canvas and jsPDF from pdf-service3 folder
        const script1 = document.createElement('script');
        script1.src = chrome.runtime.getURL('pdf-service3/html2canvas.min.js');
        script1.onerror = () => {
          document.body.removeChild(tempDiv);
          reject(new Error('Failed to load html2canvas library'));
        };
        
        const script2 = document.createElement('script');
        script2.src = chrome.runtime.getURL('pdf-service3/jspdf.umd.min.js');
        script2.onerror = () => {
          document.body.removeChild(tempDiv);
          reject(new Error('Failed to load jsPDF library'));
        };
        
        script1.onload = () => {
          script2.onload = () => {
            // Wait a moment for libraries to initialize
            setTimeout(() => {
              // Check if libraries loaded properly
              if (typeof html2canvas === 'undefined') {
                document.body.removeChild(tempDiv);
                reject(new Error('html2canvas library failed to load'));
                return;
              }
              if (typeof window.jspdf === 'undefined') {
                document.body.removeChild(tempDiv);
                reject(new Error('jsPDF library failed to load'));
                return;
              }

              console.log('🎨 Starting html2canvas conversion...');
              console.log('🎨 Temp div content:', tempDiv.innerHTML.substring(0, 200) + '...');
              console.log('🎨 Temp div scroll height:', tempDiv.scrollHeight);
              
              // Generate PDF
              html2canvas(tempDiv, {
                scale: 2,
                useCORS: true,
                allowTaint: true,
                backgroundColor: '#ffffff',
                width: 800,
                height: tempDiv.scrollHeight
              }).then(canvas => {
                console.log('✅ html2canvas conversion successful');
                console.log('🎨 Canvas dimensions:', canvas.width, 'x', canvas.height);
                const imgData = canvas.toDataURL('image/png');
                const { jsPDF } = window.jspdf;
                const pdf = new jsPDF({
                  orientation: settings.orientation,
                  unit: 'mm',
                  format: settings.pageSize
                });
                
                const imgWidth = pdf.internal.pageSize.getWidth();
                const pageHeight = pdf.internal.pageSize.getHeight();
                const imgHeight = (canvas.height * imgWidth) / canvas.width;
                let heightLeft = imgHeight;
                let position = 0;
                
                pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
                heightLeft -= pageHeight;
                
                while (heightLeft >= 0) {
                  position = heightLeft - imgHeight;
                  pdf.addPage();
                  pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
                  heightLeft -= pageHeight;
                }
                
                // Convert to blob and download
                const pdfBlob = pdf.output('blob');
                const url = URL.createObjectURL(pdfBlob);
                
                // Create download link
                const link = document.createElement('a');
                link.href = url;
                link.download = settings.filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Clean up
                URL.revokeObjectURL(url);
                document.body.removeChild(tempDiv);
                
                console.log('✅ PDF generated and downloaded:', settings.filename);
                resolve(pdfBlob);
                
              }).catch(error => {
                console.error('❌ html2canvas conversion failed:', error);
                document.body.removeChild(tempDiv);
                reject(error);
              });
            }, 100);
          };
        };
        
        document.head.appendChild(script1);
        document.head.appendChild(script2);
        
      } catch (error) {
        reject(error);
      }
    });
  }
}

// ============================================================================
// RESUME MANAGER CLASS
// ============================================================================

/**
 * Manages resume uploads, storage, and selection
 */
class ResumeManager {
  constructor() {
    this.resumes = [];
    this.selectedResumeId = null;
  }

  /**
   * Load resumes from storage
   */
  loadResumes(resumes, selectedId) {
    this.resumes = resumes || [];
    this.selectedResumeId = selectedId || null;
    this.updateUI();
  }

  /**
   * Add a new resume
   */
  async addResume(file) {
    const resumeId = 'resume_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    const resume = {
      id: resumeId,
      name: file.name,
      size: file.size,
      type: file.type,
      uploadDate: new Date().toISOString(),
      content: null,
      file: file
    };

    this.resumes.push(resume);

    // Auto-select first resume
    if (this.resumes.length === 1) {
      this.selectedResumeId = resumeId;
    }

    this.saveToStorage();
    this.updateUI();
    
    // Read the file content and wait for it to complete
    await this.readFileContent(file, resumeId);
    
    console.log('📄 Added resume:', file.name);
    return resumeId;
  }

  /**
   * Read file content and store it in the resume
   */
  readFileContent(file, resumeId) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = (event) => {
        const content = event.target.result;
        console.log('📄 FileReader onload triggered');
        console.log('📄 Raw file content length:', content.length);
        console.log('📄 Raw file content preview:', content.substring(0, 200) + '...');
        
        // Find and update the resume with content
        const resume = this.resumes.find(r => r.id === resumeId);
        if (resume) {
          resume.content = content;
          this.saveToStorage();
          console.log('📄 Resume content stored successfully');
          console.log('📄 Read resume content:', content.substring(0, 100) + '...');
          resolve(content);
        } else {
          console.error('❌ Resume not found after reading file');
          reject(new Error('Resume not found after reading file'));
        }
      };
      
      reader.onerror = (error) => {
        console.error('❌ Error reading file:', error);
        reject(error);
      };
      
      // Read as text
      reader.readAsText(file);
    });
  }

  /**
   * Select a resume
   */
  selectResume(resumeId) {
    this.selectedResumeId = resumeId;
    this.saveToStorage();
    this.updateUI();
    console.log('📄 Selected resume:', resumeId);
  }

  /**
   * Delete a resume
   */
  deleteResume(resumeId) {
    if (confirm('Are you sure you want to delete this resume?')) {
      this.resumes = this.resumes.filter(resume => resume.id !== resumeId);
      
      // Select first available resume if current one was deleted
      if (this.selectedResumeId === resumeId) {
        this.selectedResumeId = this.resumes.length > 0 ? this.resumes[0].id : null;
      }
      
      this.saveToStorage();
      this.updateUI();
      console.log('📄 Deleted resume:', resumeId);
    }
  }

  /**
   * Get selected resume
   */
  getSelectedResume() {
    return this.resumes.find(resume => resume.id === this.selectedResumeId);
  }

  /**
   * Save resumes to storage
   */
  saveToStorage() {
    chrome.storage.local.set({
      userResumes: this.resumes,
      selectedResumeId: this.selectedResumeId
    });
  }

  /**
   * Update the UI with current resume data
   */
  updateUI() {
    const resumeItems = document.getElementById('resumeItems');
    const resumeCount = document.getElementById('resumeCount');
    const fileInfo = document.getElementById('fileInfo');

    if (!resumeItems || !resumeCount) return;

    // Update count
    resumeCount.textContent = `${this.resumes.length} resume${this.resumes.length !== 1 ? 's' : ''}`;

    // Update file info
    if (fileInfo) {
      const selectedResume = this.getSelectedResume();
      if (selectedResume) {
        fileInfo.innerHTML = `<strong>${selectedResume.name}</strong> selected as base resume<br><small>Ready for tailoring</small>`;
      } else if (this.resumes.length > 0) {
        fileInfo.textContent = 'Click on a resume to select it as your base';
      } else {
        fileInfo.textContent = 'No resumes uploaded yet';
      }
    }

    // Clear and rebuild resume list
    resumeItems.innerHTML = '';

    if (this.resumes.length === 0) {
      resumeItems.innerHTML = `
        <div class="resume-item empty">
          <span>No resumes uploaded yet</span>
        </div>
      `;
      return;
    }

    // Add resume items
    this.resumes.forEach((resume) => {
      const resumeItem = document.createElement('div');
      resumeItem.className = `resume-item ${resume.id === this.selectedResumeId ? 'selected' : ''}`;
      resumeItem.dataset.resumeId = resume.id;

      const uploadDate = new Date(resume.uploadDate).toLocaleDateString();

      resumeItem.innerHTML = `
        <div class="resume-item-info">
          <span class="resume-item-icon">📄</span>
          <div class="resume-item-details">
            <div class="resume-item-name">${resume.name}</div>
            <div class="resume-item-date">Uploaded: ${uploadDate}</div>
          </div>
        </div>
        <div class="resume-item-actions">
          <button class="resume-action-btn select-btn" data-resume-id="${resume.id}">
            ${resume.id === this.selectedResumeId ? '✓ Selected' : 'Select'}
          </button>
          <button class="resume-action-btn delete" data-resume-id="${resume.id}">Delete</button>
        </div>
        <div class="resume-item-indicator">${resume.id === this.selectedResumeId ? '✓' : '→'}</div>
      `;

      // Add event listeners for buttons
      const selectBtn = resumeItem.querySelector('.select-btn');
      const deleteBtn = resumeItem.querySelector('.delete');
      
      selectBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectResume(resume.id);
      });
      
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteResume(resume.id);
      });

      // Make entire item clickable
      resumeItem.addEventListener('click', (e) => {
        if (!e.target.classList.contains('resume-action-btn')) {
          this.selectResume(resume.id);
        }
      });

      resumeItems.appendChild(resumeItem);
    });
  }
}

// ============================================================================
// JOB SCRAPER CLASS
// ============================================================================

/**
 * Handles job description scraping from various job sites
 */
class JobScraper {
  constructor() {
    this.isManualEdit = false;
    this.lastScrapedJobDescription = '';
  }

  /**
   * Check if current page is a job site
   */
  isJobSite() {
    const url = window.location.href.toLowerCase();
    return this.config.JOB_SITES.some(site => url.includes(site));
  }

  /**
   * Scrape job description from current page
   */
  async scrapeJobDescription() {
    try {
      console.log('🔍 Scraping job description...');

      if (this.isManualEdit) {
        console.log('⏭️ Skipping auto-scrape - user has manually edited job description');
        return { success: false, error: 'Manual edit mode active' };
      }

      // Get active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        return { success: false, error: 'No active tab found' };
      }

      // Send message to content script
      const response = await chrome.tabs.sendMessage(tab.id, { action: 'extractJobDescription' });

      if (response && response.success && response.jobDescription) {
        const scrapedText = response.jobDescription.trim();
        const jobTitle = response.jobTitle || 'Unknown Job Title';

        if (scrapedText.length > 50) {
          this.lastScrapedJobDescription = scrapedText;
          
          // Save to storage
          chrome.storage.local.set({ 
            jobText: scrapedText, 
            jobTitle: jobTitle 
          });

          console.log('✅ Scraped job description:', scrapedText.length, 'characters');
          console.log('✅ Job title:', jobTitle);

          return {
            success: true,
            jobDescription: scrapedText,
            jobTitle: jobTitle
          };
        } else {
          return { success: false, error: 'Insufficient content found' };
        }
      } else {
        const errorMessage = response?.error || 'Failed to scrape job description';
        return { success: false, error: errorMessage };
      }

    } catch (error) {
      console.error('❌ Error scraping job description:', error);
      return { success: false, error: error.message };
    }
  }
}

// ============================================================================
// UI CLASS
// ============================================================================

/**
 * Manages all UI interactions and updates
 */
class UI {
  constructor() {
    this.isBarbieMode = false;
  }

  /**
   * Initialize the UI
   */
  init() {
    console.log('🎨 Initializing UI...');
    this.updateTextBoxInfo();
    this.checkButtonShinyStatus();
    this.showInitialJobDescStatus();
    console.log('✅ UI initialized');
  }

  /**
   * Set job description in textarea
   */
  setJobDescription(text) {
    const textarea = document.getElementById('jobDesc');
    if (textarea) {
      textarea.value = text;
      this.updateTextBoxInfo();
    }
  }

  /**
   * Get job description from textarea
   */
  getJobDescription() {
    const textarea = document.getElementById('jobDesc');
    return textarea ? textarea.value.trim() : '';
  }

  /**
   * Set job title display
   */
  setJobTitle(jobTitle) {
    const jobTitleElement = document.getElementById('jobTitleDisplay');
    if (jobTitleElement) {
      if (jobTitle && jobTitle.trim() && jobTitle !== 'Unknown Job Title') {
        jobTitleElement.textContent = jobTitle;
        jobTitleElement.style.display = 'block';
      } else {
        jobTitleElement.style.display = 'none';
      }
    }
  }

  /**
   * Set barbie mode
   */
  setBarbieMode(enabled) {
    this.isBarbieMode = enabled;
    const body = document.body;
    if (enabled) {
      body.classList.add('barbie-mode');
    } else {
      body.classList.remove('barbie-mode');
    }
  }

  /**
   * Toggle barbie mode
   */
  toggleBarbieMode() {
    console.log('🎀 Toggling Barbie mode...');
    this.isBarbieMode = !this.isBarbieMode;
    this.setBarbieMode(this.isBarbieMode);
    
    // Save to storage
    chrome.storage.local.set({ barbieMode: this.isBarbieMode });
    
    console.log(this.isBarbieMode ? '🎀 Barbie mode enabled' : '🎨 Cyberpunk mode enabled');
  }

  /**
   * Update text box info (character count and status)
   */
  updateTextBoxInfo() {
    const textarea = document.getElementById('jobDesc');
    const charCount = document.getElementById('charCount');
    const scrapeStatus = document.getElementById('scrapeStatus');

    if (!textarea || !charCount || !scrapeStatus) return;

    const currentText = textarea.value;
    const textLength = currentText.length;

    // Update character count
    charCount.textContent = `${textLength} character${textLength !== 1 ? 's' : ''}`;

    // Update scrape status
    if (textLength === 0) {
      scrapeStatus.textContent = 'No content';
      scrapeStatus.className = 'scrape-status';
    } else if (textLength < 50) {
      scrapeStatus.textContent = 'Incomplete';
      scrapeStatus.className = 'scrape-status warning';
    } else if (textLength < 200) {
      scrapeStatus.textContent = 'Short description';
      scrapeStatus.className = 'scrape-status warning';
    } else {
      scrapeStatus.textContent = 'Ready';
      scrapeStatus.className = 'scrape-status success';
    }

    this.checkButtonShinyStatus();
  }

  /**
   * Check if button should be shiny
   */
  checkButtonShinyStatus() {
    const textarea = document.getElementById('jobDesc');
    if (!textarea) return;

    const currentText = textarea.value.trim();
    const createResumeBtn = document.getElementById('createResumeBtn');

    if (currentText.length > 200) {
      createResumeBtn?.classList.add('shiny');
    } else {
      createResumeBtn?.classList.remove('shiny');
    }
  }

  /**
   * Show initial job description status
   */
  showInitialJobDescStatus() {
    const textarea = document.getElementById('jobDesc');
    if (!textarea) return;

    const currentText = textarea.value.trim();

    if (currentText.length > 0) {
      if (currentText.length > 100) {
        this.showInfo('Job description content available');
      } else {
        this.showWarning('Job description content detected (may be incomplete)');
      }
    } else {
      this.showInfo('No job description found - will attempt to scrape from current page');
    }
  }

  /**
   * Focus on job description textarea
   */
  focusJobDescriptionTextarea() {
    const textarea = document.getElementById('jobDesc');
    if (textarea) {
      textarea.focus();
      textarea.placeholder = 'Paste the job description here...\n\n💡 Tip: Copy the job description from the website and paste it here.';
    }
  }

  /**
   * Handle manual input
   */
  handleManualInput() {
    this.showInfo('Manual mode - paste job description');
  }

  /**
   * Update authentication UI
   */
  async updateAuthUI() {
    if (!auth) return;

    try {
      const isAuthenticated = await auth.isAuthenticated();
      const user = await auth.getCurrentUser();
      const loginBtn = document.getElementById('loginBtn');

      if (isAuthenticated && user) {
        await this.updateCreditsDisplay();
        if (loginBtn) {
          loginBtn.textContent = 'Sign Out';
          loginBtn.onclick = () => this.handleSignOut();
        }
      } else {
        await this.updateCreditsDisplay();
        if (loginBtn) {
          loginBtn.textContent = 'Get Hired';
          loginBtn.onclick = () => this.handleAuthButtonClick();
        }
      }
    } catch (error) {
      console.error('Error updating auth UI:', error);
    }
  }

  /**
   * Handle authentication button click
   */
  handleAuthButtonClick() {
    const authSection = document.getElementById('authSection');
    const loginBtn = document.getElementById('loginBtn');

    if (authSection && loginBtn) {
      authSection.style.display = 'block';
      loginBtn.style.display = 'none';
      
      // Focus on email field
      const signInEmail = document.getElementById('signInEmail');
      if (signInEmail) {
        signInEmail.focus();
      }
    }
  }

  /**
   * Handle sign out
   */
  async handleSignOut() {
    try {
      if (!auth) return;
      
      await auth.signOut();
      await this.updateAuthUI();
      
      const loginBtn = document.getElementById('loginBtn');
      if (loginBtn) {
        loginBtn.textContent = 'Get Hired';
        loginBtn.onclick = () => this.handleAuthButtonClick();
      }
    } catch (error) {
      console.error('Error signing out:', error);
    }
  }

  /**
   * Close authentication section
   */
  closeAuthSection() {
    const authSection = document.getElementById('authSection');
    const loginBtn = document.getElementById('loginBtn');
    const authMessage = document.getElementById('authMessage');

    if (authSection && loginBtn) {
      authSection.style.display = 'none';
      loginBtn.style.display = 'block';
    }

    if (authMessage) {
      authMessage.textContent = '';
      authMessage.className = 'auth-message';
    }

    this.updateAuthUI();
  }

  /**
   * Switch to sign in tab
   */
  switchToSignIn() {
    const signInTab = document.getElementById('signInTab');
    const signUpTab = document.getElementById('signUpTab');
    const signInForm = document.getElementById('signInForm');
    const signUpForm = document.getElementById('signUpForm');
    const authMessage = document.getElementById('authMessage');

    if (signInTab && signUpTab && signInForm && signUpForm) {
      signInTab.classList.add('active');
      signUpTab.classList.remove('active');
      signInForm.style.display = 'flex';
      signUpForm.style.display = 'none';
    }

    if (authMessage) {
      authMessage.textContent = '';
      authMessage.className = 'auth-message';
    }
  }

  /**
   * Switch to sign up tab
   */
  switchToSignUp() {
    const signInTab = document.getElementById('signInTab');
    const signUpTab = document.getElementById('signUpTab');
    const signInForm = document.getElementById('signInForm');
    const signUpForm = document.getElementById('signUpForm');
    const authMessage = document.getElementById('authMessage');

    if (signInTab && signUpTab && signInForm && signUpForm) {
      signUpTab.classList.add('active');
      signInTab.classList.remove('active');
      signUpForm.style.display = 'flex';
      signInForm.style.display = 'none';
    }

    if (authMessage) {
      authMessage.textContent = '';
      authMessage.className = 'auth-message';
    }
  }

  /**
   * Update credits display
   */
  async updateCreditsDisplay() {
    try {
      const creditsAmount = document.getElementById('creditsAmount');
      if (!creditsAmount) return;

      if (auth) {
        const isAuthenticated = await auth.isAuthenticated();
        if (isAuthenticated) {
          const rateLimitInfo = await auth.getRateLimitInfo();
          if (rateLimitInfo) {
            if (rateLimitInfo.is_paying_user) {
              creditsAmount.textContent = '∞';
            } else {
              creditsAmount.textContent = (rateLimitInfo.monthly_generations || 0).toString();
            }
          } else {
            creditsAmount.textContent = '0';
          }
        } else {
          creditsAmount.textContent = '0';
        }
      } else {
        creditsAmount.textContent = '0';
      }
    } catch (error) {
      console.error('Error updating credits display:', error);
    }
  }

  /**
   * Show loading message
   */
  showLoading(message) {
    console.log('⏳ Loading:', message);
    // Show loading state in UI
    const createResumeBtn = document.getElementById('createResumeBtn');
    if (createResumeBtn) {
      createResumeBtn.textContent = 'Generating...';
      createResumeBtn.disabled = true;
      createResumeBtn.classList.add('loading');
    }
  }

  /**
   * Show success message
   */
  showSuccess(message) {
    console.log('✅ Success:', message);
    // Reset button state
    const createResumeBtn = document.getElementById('createResumeBtn');
    if (createResumeBtn) {
      createResumeBtn.textContent = 'Generate Cover Letter & Resume';
      createResumeBtn.disabled = false;
      createResumeBtn.classList.remove('loading');
    }
    
    // Show success message (could be enhanced with a toast notification)
    alert(message);
  }

  /**
   * Show error message
   */
  showError(message) {
    console.log('❌ Error:', message);
    // Reset button state
    const createResumeBtn = document.getElementById('createResumeBtn');
    if (createResumeBtn) {
      createResumeBtn.textContent = 'Generate Cover Letter & Resume';
      createResumeBtn.disabled = false;
      createResumeBtn.classList.remove('loading');
    }
    
    // Show error message
    alert('Error: ' + message);
  }

  /**
   * Show info message
   */
  showInfo(message) {
    console.log('ℹ️ Info:', message);
    // Could be enhanced with a subtle notification
  }

  /**
   * Show warning message
   */
  showWarning(message) {
    console.log('⚠️ Warning:', message);
    // Could be enhanced with a warning notification
  }

  /**
   * Show authentication message
   */
  showAuthMessage(message, type) {
    const authMessage = document.getElementById('authMessage');
    if (authMessage) {
      authMessage.textContent = message;
      authMessage.className = `auth-message ${type}`;
    }
  }

  /**
   * Display results
   */
  displayResults(resume, coverLetter) {
    const resultsSection = document.getElementById('resultsSection');
    const resumePreview = document.getElementById('resumePreview');

    if (resultsSection && resumePreview) {
      resultsSection.classList.add('show');
      resumePreview.innerHTML = `
        <h3>Generated Resume</h3>
        <div class="resume-content">${resume}</div>
        <h3>Generated Cover Letter</h3>
        <div class="cover-letter-content">${coverLetter}</div>
      `;
    }
  }
}

// ============================================================================
// INITIALIZATION
// ============================================================================

// Create global app instance
let app = null;

// Initialize when DOM is loaded
window.onload = async function() {
  console.log('🚀 Popup window loaded');
  
  // Create and initialize app
  app = new RezlieApp();
  await app.init();
  
  console.log('✅ Rezlie popup initialization complete');
};

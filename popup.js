// Global auth variable
let auth = null;

console.log('📄 popup.js loaded');

window.onload = function () {
  console.log('🚀 Popup window loaded');
  
  // Add a visible indicator that the popup loaded
  const body = document.body;
  if (body) {
    body.style.border = '2px solid #00ffff';
    body.style.boxShadow = '0 0 20px rgba(0, 255, 255, 0.5)';
    console.log('🎨 Added visual indicator to popup');
  }
  
  // PDF Service Configuration
  const PDF_SERVICE_URL = 'https://pdf-service2-5xlwxkuud-avidshotzs-projects.vercel.app/api/success';

  // Local PDF generation function using html2canvas and jsPDF
  async function generatePDFFromHTML(htmlContent, filename = 'document.pdf') {
    try {
        console.log('🚀 Generating PDF locally with HTML length:', htmlContent.length);
        
        // Check HTML size and warn if too large
        const htmlBytes = new Blob([htmlContent]).size;
        const htmlKB = (htmlBytes / 1024).toFixed(1);
        console.log('📊 HTML content size:', htmlKB, 'KB');
        
        if (htmlBytes > 100 * 1024) { // 100KB limit
            console.warn('⚠️ HTML content is quite large:', htmlKB, 'KB - this might cause issues');
        }
        
        return new Promise((resolve, reject) => {
            // Create a temporary div to render the HTML
            const tempDiv = document.createElement('div');
            tempDiv.style.position = 'absolute';
            tempDiv.style.left = '-9999px';
            tempDiv.style.top = '-9999px';
            tempDiv.style.width = '800px';
            tempDiv.style.backgroundColor = 'white';
            tempDiv.style.padding = '20px';
            tempDiv.innerHTML = htmlContent;
            document.body.appendChild(tempDiv);
            
            // Load html2canvas and jsPDF from local files
            const script1 = document.createElement('script');
            script1.src = chrome.runtime.getURL('html2canvas.min.js');
            script1.onerror = function() {
                console.error('Error: Failed to load html2canvas library');
                document.body.removeChild(tempDiv);
                reject(new Error('Failed to load html2canvas library'));
            };
            
            const script2 = document.createElement('script');
            script2.src = chrome.runtime.getURL('jspdf.umd.min.js');
            script2.onerror = function() {
                console.error('Error: Failed to load jsPDF library');
                document.body.removeChild(tempDiv);
                reject(new Error('Failed to load jsPDF library'));
            };
            
            script1.onload = function() {
                script2.onload = function() {
                    // Wait a moment for libraries to initialize
                    setTimeout(() => {
                        // Check if libraries loaded properly
                        if (typeof html2canvas === 'undefined') {
                            console.error('Error: html2canvas library failed to load');
                            document.body.removeChild(tempDiv);
                            reject(new Error('html2canvas library failed to load'));
                            return;
                        }
                        if (typeof window.jspdf === 'undefined') {
                            console.error('Error: jsPDF library failed to load');
                            document.body.removeChild(tempDiv);
                            reject(new Error('jsPDF library failed to load'));
                            return;
                        }
                        
                        // Generate PDF
                        html2canvas(tempDiv, {
                            scale: 2,
                            useCORS: true,
                            allowTaint: true,
                            backgroundColor: '#ffffff',
                            width: 800,
                            height: tempDiv.scrollHeight
                        }).then(canvas => {
                            const imgData = canvas.toDataURL('image/png');
                            const { jsPDF } = window.jspdf;
                            const pdf = new jsPDF({
                                orientation: 'portrait',
                                unit: 'mm',
                                format: 'A4'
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
                            
                            // Convert to base64 and resolve
                            const pdfBase64 = pdf.output('datauristring').split(',')[1];
                            
                            // Clean up
                            document.body.removeChild(tempDiv);
                            
                            console.log('✅ PDF generated successfully locally');
                            resolve(pdfBase64);
                        }).catch(error => {
                            console.error('Error generating PDF:', error);
                            document.body.removeChild(tempDiv);
                            reject(error);
                        });
                    }, 100); // Small delay to ensure libraries are ready
                };
                document.head.appendChild(script2);
            };
            document.head.appendChild(script1);
        });
    } catch (error) {
        console.error('💥 PDF generation error:', error);
        throw error;
    }
}
  
  // Load saved job description, credits, barbie mode, auth state, and resume data from storage
  console.log('🔍 Loading data from chrome storage...');
  chrome.storage.local.get(['jobText', 'credits', 'barbieMode', 'supabase_session', 'selectedResumeCategory', 'resumeCategories'], function (result) {
    console.log('📦 Storage result:', result);
    if (result.jobText) {
      document.getElementById('jobDesc').value = result.jobText;
    }
    // Don't set credits here - let updateCreditsDisplay() handle it with real database data
    if (result.barbieMode) {
      document.body.classList.add('barbie-mode');
      document.getElementById('barbieModeBtn').classList.add('active');
    }
    
    // Load saved resume categories and selection
    if (result.resumeCategories) {
      window.resumeCategories = result.resumeCategories;
      updateResumeDropdown();
    } else {
      // Initialize default categories
      window.resumeCategories = {
        'marketing-resume': {
          name: 'Marketing Resume',
          content: '',
          lastUsed: null
        },
        'developer-resume': {
          name: 'Developer Resume', 
          content: '',
          lastUsed: null
        },
        'custom-resume': {
          name: 'Custom Resume',
          content: '',
          lastUsed: null
        },
        'uploaded-resume': {
          name: 'Uploaded Resume',
          content: '',
          lastUsed: null
        }
      };
    }
    
    // Set the previously selected category
    if (result.selectedResumeCategory) {
      document.getElementById('resumeSelect').value = result.selectedResumeCategory;
    }
    
    // Always initialize auth to check for existing sessions
    initAuth();
    
    // Update credits display with real data from database
    updateCreditsDisplay();
    
    // Check for background-scraped data first, then auto-scrape if needed
    checkBackgroundScrapedData();
  });
  
  // Function to update the resume dropdown with current categories
  function updateResumeDropdown() {
    const resumeSelect = document.getElementById('resumeSelect');
    if (!resumeSelect || !window.resumeCategories) return;
    
    // Clear existing options
    resumeSelect.innerHTML = '';
    
    // Add options for each category
    Object.keys(window.resumeCategories).forEach(categoryId => {
      const category = window.resumeCategories[categoryId];
      const option = document.createElement('option');
      option.value = categoryId;
      
      // Add last used date to the display name if available
      let displayName = category.name;
      if (category.lastUsed) {
        const lastUsedDate = new Date(category.lastUsed);
        const dateStr = lastUsedDate.toLocaleDateString();
        displayName += ` (Last used: ${dateStr})`;
      }
      
      option.textContent = displayName;
      resumeSelect.appendChild(option);
    });
  }
  
  // Function to save resume categories to storage
  function saveResumeCategories() {
    if (window.resumeCategories) {
      chrome.storage.local.set({ resumeCategories: window.resumeCategories }, function() {
        console.log('💾 Resume categories saved to storage');
      });
    }
  }
  
  // Function to save selected resume category
  function saveSelectedResumeCategory(categoryId) {
    chrome.storage.local.set({ selectedResumeCategory: categoryId }, function() {
      console.log('💾 Selected resume category saved:', categoryId);
    });
  }
  
  // Function to get current resume content based on selection
  function getCurrentResumeContent() {
    const selectedCategory = document.getElementById('resumeSelect').value;
    if (window.resumeCategories && window.resumeCategories[selectedCategory]) {
      return window.resumeCategories[selectedCategory].content || '';
    }
    return '';
  }
  
  // Function to save resume content for current category
  function saveResumeContent(content) {
    const selectedCategory = document.getElementById('resumeSelect').value;
    if (window.resumeCategories && window.resumeCategories[selectedCategory]) {
      window.resumeCategories[selectedCategory].content = content;
      window.resumeCategories[selectedCategory].lastUsed = new Date().toISOString();
      saveResumeCategories();
      console.log('💾 Resume content saved for category:', selectedCategory);
    }
  }
  
  // Function to add a new resume category
  function addResumeCategory(categoryId, categoryName) {
    if (!window.resumeCategories) {
      window.resumeCategories = {};
    }
    
    window.resumeCategories[categoryId] = {
      name: categoryName,
      content: '',
      lastUsed: null
    };
    
    saveResumeCategories();
    updateResumeDropdown();
    console.log('➕ New resume category added:', categoryId, categoryName);
  }

  // Initialize authentication
  function initAuth() {
    console.log('🔧 Starting auth initialization...');
    try {
      // Import auth module
      console.log('📥 Importing auth module...');
      import('./auth.js').then(module => {
        const { RezlieAuth } = module;
        auth = new RezlieAuth();
        console.log('✅ Authentication initialized');
        updateAuthUI();
      }).catch(error => {
        console.error('Failed to load auth module:', error);
      });
    } catch (error) {
      console.error('Error initializing auth:', error);
    }
  }
  
  // Update UI based on authentication state
  async function updateAuthUI() {
    if (!auth) {
      console.log('❌ Auth object not available');
      return;
    }
    
    try {
      console.log('🔍 Checking authentication status...');
      const isAuthenticated = await auth.isAuthenticated();
      console.log('🔍 isAuthenticated result:', isAuthenticated);
      const user = await auth.getCurrentUser();
      console.log('🔍 getCurrentUser result:', user);
      
      const loginBtn = document.getElementById('loginBtn');
      
      if (isAuthenticated && user) {
        // User is logged in, update credits from database
        await updateCreditsDisplay();
        console.log('✅ User authenticated:', user.email);
        
        // Update login button to show sign out
        if (loginBtn) {
          loginBtn.textContent = 'Sign Out';
          loginBtn.onclick = handleSignOut;
        }
      } else {
        // User is not logged in, set credits to 0
        await updateCreditsDisplay();
        console.log('❌ User not authenticated');
        
        // Update login button to show sign in
        if (loginBtn) {
          loginBtn.textContent = 'Sign In to Tailor 3 Resumes';
          loginBtn.onclick = handleSignIn;
        }
      }
    } catch (error) {
      console.error('Error updating auth UI:', error);
    }
  }
  
  // Handle sign in button click
  function handleSignIn() {
    console.log('🔐 Sign In button clicked');
    const authSection = document.getElementById('authSection');
    const loginBtn = document.getElementById('loginBtn');
    
    if (!authSection) {
      console.error('❌ Auth section not found!');
      return;
    }
    
    authSection.style.display = 'block';
    loginBtn.style.display = 'none';
    console.log('✅ Auth section shown');
  }
  
  // Handle sign out
  async function handleSignOut() {
    console.log('🔐 Sign Out button clicked');
    
    try {
      if (!auth) {
        await initAuth();
      }
      
      await auth.signOut();
      console.log('✅ User signed out successfully');
      
      // Update UI to show sign in state
      await updateAuthUI();
      
    } catch (error) {
      console.error('❌ Error signing out:', error);
    }
  }
  
  // Function to update credits display with real data from database
  async function updateCreditsDisplay() {
    try {
      const creditsAmount = document.getElementById('creditsAmount');
      if (!creditsAmount) return;

      if (auth) {
        const isAuthenticated = await auth.isAuthenticated();
        if (isAuthenticated) {
          // User is authenticated, get real data from database
          const rateLimitInfo = await auth.getRateLimitInfo();
          
          if (rateLimitInfo) {
            if (rateLimitInfo.is_paying_user) {
              creditsAmount.textContent = '∞'; // Unlimited for paying users
              chrome.storage.local.set({ credits: '∞' });
            } else {
              // Use monthly_generations from database
              const remainingCredits = rateLimitInfo.monthly_generations || 0;
              creditsAmount.textContent = remainingCredits.toString();
              chrome.storage.local.set({ credits: remainingCredits });
            }
            console.log('💰 Credits display updated with database data:', rateLimitInfo);
          } else {
            // No rate limit info found, set to 0
            creditsAmount.textContent = '0';
            chrome.storage.local.set({ credits: 0 });
            console.log('⚠️ No rate limit info found, setting credits to 0');
          }
        } else {
          // User not authenticated, show 0 credits
          creditsAmount.textContent = '0';
          chrome.storage.local.set({ credits: 0 });
          console.log('🔒 User not authenticated, setting credits to 0');
        }
      } else {
        // Auth not initialized, show 0 credits
        creditsAmount.textContent = '0';
        chrome.storage.local.set({ credits: 0 });
        console.log('🔒 Auth not initialized, setting credits to 0');
      }
    } catch (error) {
      console.error('❌ Error updating credits display:', error);
      // Fallback to 0 credits on error
      const creditsAmount = document.getElementById('creditsAmount');
      if (creditsAmount) {
        creditsAmount.textContent = '0';
        chrome.storage.local.set({ credits: 0 });
      }
    }
  }
  
  // Global variables for auto-scraping and undo functionality
  let lastScrapedJobDescription = '';
  let isManualEdit = false;
  let lastManualEdit = '';
  
  // Function to check for background-scraped data
  async function checkBackgroundScrapedData() {
    const jobDescTextarea = document.getElementById('jobDesc');
    if (!jobDescTextarea) return;
    
    try {
      // Check if we have recently scraped data from background script
      const result = await chrome.storage.local.get(['jobText', 'lastScrapedUrl', 'lastScrapedTime']);
      
      if (result.jobText && result.lastScrapedTime) {
        const lastScrapedTime = new Date(result.lastScrapedTime);
        const now = new Date();
        const timeDiff = now - lastScrapedTime;
        
        // Use background-scraped data if it's less than 5 minutes old
        if (timeDiff < 5 * 60 * 1000) {
          lastScrapedJobDescription = result.jobText;
          jobDescTextarea.value = result.jobText;
          isManualEdit = false;
          hideUndoButton();
          
          console.log('✅ Using background-scraped data:', result.jobText.length, 'characters');
          showScrapeIndicator('✅ Background-scraped', 'success');
          return;
        }
      }
      
      // If no recent background data, auto-scrape
      console.log('🔄 No recent background data, auto-scraping...');
      await autoScrapeJobDescription();
      
    } catch (error) {
      console.error('❌ Error checking background data:', error);
      // Fallback to auto-scrape
      await autoScrapeJobDescription();
    }
  }
  
  // Function to auto-scrape job description
  async function autoScrapeJobDescription() {
    const jobDescTextarea = document.getElementById('jobDesc');
    if (!jobDescTextarea) return;
    
    // Don't auto-scrape if user has manually edited the text
    if (isManualEdit) {
      console.log('⏭️ Skipping auto-scrape - user has manually edited job description');
      return;
    }
    
    console.log('🔍 Auto-scraping job description...');
    
    try {
      // Get the active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab) {
        console.log('❌ No active tab found');
        return;
      }
      
      // Extract job description from the current page
      let response;
      try {
        console.log('🔍 Attempting to send message to content script...');
        response = await chrome.tabs.sendMessage(tab.id, { action: 'extractJobDescription' });
        console.log('✅ Auto-scrape response:', response);
      } catch (error) {
        console.error('❌ Error during auto-scrape:', error);
        return;
      }
      
      if (response && response.success && response.jobDescription) {
        const scrapedText = response.jobDescription.trim();
        
        // Only update if we got meaningful content
        if (scrapedText.length > 50) {
          lastScrapedJobDescription = scrapedText;
          jobDescTextarea.value = scrapedText;
          
          // Save to storage
          chrome.storage.local.set({ jobText: scrapedText });
          
          console.log('✅ Auto-scraped job description:', scrapedText.length, 'characters');
          
          // Show success indicator
          showScrapeIndicator('✅ Auto-scraped', 'success');
        } else {
          console.log('⚠️ Auto-scrape returned insufficient content');
          showScrapeIndicator('⚠️ No job description found', 'warning');
        }
      } else {
        console.log('❌ Auto-scrape failed or returned no content');
        showScrapeIndicator('❌ Scrape failed', 'error');
      }
    } catch (error) {
      console.error('❌ Error during auto-scrape:', error);
      showScrapeIndicator('❌ Scrape error', 'error');
    }
  }
  
  // Function to show scrape status indicator
  function showScrapeIndicator(message, type) {
    const jobDescTextarea = document.getElementById('jobDesc');
    if (!jobDescTextarea) return;
    
    // Create or update indicator
    let indicator = document.getElementById('scrape-indicator');
    if (!indicator) {
      indicator = document.createElement('div');
      indicator.id = 'scrape-indicator';
      indicator.style.cssText = `
        position: absolute;
        top: 5px;
        right: 5px;
        padding: 6px 10px;
        border-radius: 6px;
        font-size: 10px;
        font-weight: 500;
        font-family: 'Segoe UI', 'Roboto', 'Arial', sans-serif;
        z-index: 1000;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        letter-spacing: 0.3px;
        backdrop-filter: blur(10px);
        border: 1px solid;
        box-shadow: 0 0 15px rgba(0, 255, 255, 0.15);
        backdrop-filter: blur(10px);
      `;
      jobDescTextarea.parentElement.style.position = 'relative';
      jobDescTextarea.parentElement.appendChild(indicator);
    }
    
    // Set styling based on type using app's design system
    switch (type) {
      case 'success':
        indicator.style.backgroundColor = 'rgba(0, 255, 255, 0.1)';
        indicator.style.color = '#00ffff';
        indicator.style.borderColor = 'rgba(0, 255, 255, 0.3)';
        indicator.style.boxShadow = '0 0 15px rgba(0, 255, 255, 0.2)';
        break;
      case 'warning':
        indicator.style.backgroundColor = 'rgba(255, 152, 0, 0.1)';
        indicator.style.color = '#ff9800';
        indicator.style.borderColor = 'rgba(255, 152, 0, 0.3)';
        indicator.style.boxShadow = '0 0 15px rgba(255, 152, 0, 0.2)';
        break;
      case 'error':
        indicator.style.backgroundColor = 'rgba(244, 67, 54, 0.1)';
        indicator.style.color = '#f44336';
        indicator.style.borderColor = 'rgba(244, 67, 54, 0.3)';
        indicator.style.boxShadow = '0 0 15px rgba(244, 67, 54, 0.2)';
        break;
    }
    
    indicator.textContent = message;
    indicator.style.opacity = '1';
    indicator.style.transform = 'translateY(0)';
    
    // Hide after 3 seconds with smooth animation
    setTimeout(() => {
      indicator.style.opacity = '0';
      indicator.style.transform = 'translateY(-10px)';
    }, 3000);
  }
  
  // Function to handle manual text input
  function handleManualInput() {
    const jobDescTextarea = document.getElementById('jobDesc');
    if (!jobDescTextarea) return;
    
    const currentText = jobDescTextarea.value.trim();
    
    // Check if this is a manual edit (different from last scraped)
    if (currentText !== lastScrapedJobDescription && currentText.length > 0) {
      isManualEdit = true;
      lastManualEdit = currentText;
      
      // Show undo button
      showUndoButton();
      
      console.log('✏️ Manual edit detected');
    } else if (currentText === lastScrapedJobDescription) {
      // User reverted to scraped content
      isManualEdit = false;
      hideUndoButton();
      console.log('🔄 Reverted to scraped content');
    }
  }
  
  // Function to show undo button
  function showUndoButton() {
    let undoButton = document.getElementById('undo-scrape-btn');
    if (!undoButton) {
      undoButton = document.createElement('button');
      undoButton.id = 'undo-scrape-btn';
      undoButton.textContent = '↶ Undo to Last Scraped';
      undoButton.style.cssText = `
        position: absolute;
        top: 5px;
        left: 5px;
        padding: 6px 10px;
        background: rgba(0, 255, 255, 0.1);
        color: #00ffff;
        border: 1px solid rgba(0, 255, 255, 0.3);
        border-radius: 6px;
        font-size: 10px;
        font-weight: 500;
        font-family: 'Segoe UI', 'Roboto', 'Arial', sans-serif;
        cursor: pointer;
        z-index: 1000;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        letter-spacing: 0.3px;
        backdrop-filter: blur(10px);
        box-shadow: 0 0 15px rgba(0, 255, 255, 0.15);
      `;
      
      undoButton.addEventListener('mouseenter', () => {
        undoButton.style.background = 'rgba(0, 255, 255, 0.2)';
        undoButton.style.borderColor = 'rgba(0, 255, 255, 0.5)';
        undoButton.style.boxShadow = '0 0 20px rgba(0, 255, 255, 0.3)';
        undoButton.style.transform = 'translateY(-1px)';
      });
      
      undoButton.addEventListener('mouseleave', () => {
        undoButton.style.background = 'rgba(0, 255, 255, 0.1)';
        undoButton.style.borderColor = 'rgba(0, 255, 255, 0.3)';
        undoButton.style.boxShadow = '0 0 15px rgba(0, 255, 255, 0.15)';
        undoButton.style.transform = 'translateY(0)';
      });
      
      undoButton.addEventListener('click', () => {
        undoToLastScraped();
      });
      
      const jobDescTextarea = document.getElementById('jobDesc');
      if (jobDescTextarea && jobDescTextarea.parentElement) {
        jobDescTextarea.parentElement.style.position = 'relative';
        jobDescTextarea.parentElement.appendChild(undoButton);
      }
    }
    
    undoButton.style.display = 'block';
  }
  
  // Function to hide undo button
  function hideUndoButton() {
    const undoButton = document.getElementById('undo-scrape-btn');
    if (undoButton) {
      undoButton.style.display = 'none';
    }
  }
  
  // Function to undo to last scraped content
  function undoToLastScraped() {
    const jobDescTextarea = document.getElementById('jobDesc');
    if (!jobDescTextarea) return;
    
    if (lastScrapedJobDescription) {
      jobDescTextarea.value = lastScrapedJobDescription;
      isManualEdit = false;
      hideUndoButton();
      
      // Save to storage
      chrome.storage.local.set({ jobText: lastScrapedJobDescription });
      
      console.log('↶ Undone to last scraped content');
      showScrapeIndicator('↶ Restored scraped content', 'success');
    }
  }
  
  // Function to get resume history from storage
  async function getResumeHistory() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['resumeHistory'], (result) => {
        resolve(result.resumeHistory || []);
      });
    });
  }
  
  // Function to get last resume memory
  async function getLastResumeMemory() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['lastResumeMemory'], (result) => {
        resolve(result.lastResumeMemory || null);
      });
    });
  }
  
  // Resume select dropdown change handler
  document.getElementById('resumeSelect').addEventListener('change', function(event) {
    const selectedCategory = event.target.value;
    console.log('📋 Resume category changed to:', selectedCategory);
    
    // Save the selected category
    saveSelectedResumeCategory(selectedCategory);
    
    // Load the content for this category if it exists
    if (window.resumeCategories && window.resumeCategories[selectedCategory]) {
      const categoryContent = window.resumeCategories[selectedCategory].content;
      if (categoryContent) {
        console.log('📄 Loading saved content for category:', selectedCategory);
        
        // Show a small preview in the file info area if it's an uploaded resume
        if (selectedCategory === 'uploaded-resume') {
          const fileInfo = document.getElementById('fileInfo');
          if (fileInfo) {
            const preview = categoryContent.substring(0, 100) + (categoryContent.length > 100 ? '...' : '');
            fileInfo.innerHTML = `<strong>📄 Saved Resume Content</strong><br><small>${preview}</small>`;
          }
        }
      }
    }
  });



  // File upload handling
  const fileInput = document.getElementById('resumeFile');
  const fileInfo = document.getElementById('fileInfo');
  let uploadedResumeContent = null;

  fileInput.addEventListener('change', function(event) {
    const file = event.target.files[0];
    if (file) {
      // Update file info display
      fileInfo.textContent = `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
      
      // Read file content
      const reader = new FileReader();
      reader.onload = function(e) {
        uploadedResumeContent = e.target.result;
        
        // Auto-select "Uploaded Resume" option
        document.getElementById('resumeSelect').value = 'uploaded-resume';
        
        // Save the uploaded content to the uploaded-resume category
        saveResumeContent(uploadedResumeContent);
        
        // Show success message
        fileInfo.innerHTML = `<strong>${file.name}</strong> uploaded successfully!<br><small>Ready for tailoring</small>`;
      };
      
      if (file.type === 'text/plain' || file.type === 'application/pdf') {
        reader.readAsText(file);
      } else {
        // For Word documents, show a message that we'll process it
        uploadedResumeContent = `[Uploaded Resume: ${file.name}]`;
        fileInfo.innerHTML = `<strong>${file.name}</strong> uploaded successfully!<br><small>Ready for tailoring</small>`;
      }
    }
  });

  // Test button to add sample job description
  if (document.getElementById('testJobDescBtn')) {
    document.getElementById('testJobDescBtn').addEventListener('click', () => {
      const jobDescTextarea = document.getElementById('jobDesc');
      if (jobDescTextarea) {
        jobDescTextarea.value = 'Software Engineer position requiring JavaScript, React, Node.js, and 3+ years of experience. Must have strong problem-solving skills and experience with modern web technologies.';
        console.log('✅ Test job description added to textarea');
      }
    });
  }

  // Create Resume button
  document.getElementById('createResumeBtn').addEventListener('click', async () => {
    console.log('🎯 Create Resume button clicked');
    
    const resumePreview = document.getElementById('resumePreview');
    const resultsSection = document.getElementById('resultsSection');
    const jobDescTextarea = document.getElementById('jobDesc');
    
    console.log('🔍 Element check:', {
      resumePreview: !!resumePreview,
      resultsSection: !!resultsSection,
      jobDescTextarea: !!jobDescTextarea,
      jobDescTextareaElement: jobDescTextarea
    });
    
    if (!jobDescTextarea) {
      console.error('❌ jobDesc textarea element not found!');
      return;
    }
    
    // Additional validation to ensure textarea is properly accessible
    if (typeof jobDescTextarea.value === 'undefined') {
      console.error('❌ jobDesc textarea value is undefined!');
      return;
    }
    
    // Check if there's already text in the job description field
    const existingJobDesc = jobDescTextarea.value.trim();
    console.log('🔍 Job description check:', {
      rawValue: jobDescTextarea.value,
      trimmedValue: existingJobDesc,
      length: existingJobDesc.length,
      isEmpty: !existingJobDesc,
      textareaExists: !!jobDescTextarea,
      textareaValue: jobDescTextarea ? jobDescTextarea.value : 'NO_TEXTAREA'
    });
    
    // Double-check that we actually have no job description before showing error
    const hasJobDescription = existingJobDesc && existingJobDesc.trim().length > 0;
    
    if (!hasJobDescription) {
      // Show error if no job description
      console.log('❌ No job description found in textarea');
      console.log('🔍 Detailed check:', {
        existingJobDesc: existingJobDesc,
        length: existingJobDesc ? existingJobDesc.length : 0,
        isFalsy: !existingJobDesc,
        isEmpty: existingJobDesc === '',
        isOnlyWhitespace: existingJobDesc ? existingJobDesc.trim().length === 0 : true,
        hasJobDescription: hasJobDescription
      });
      resultsSection.classList.add('show');
      resumePreview.innerHTML = 
        '<strong>❌ No Job Description Found</strong><br><br>' +
        'Please enter a job description in the text area above or use the "Scrape Job Description" button to extract from a job posting page.<br><br>' +
        '<em>Tip: You can paste a job description directly or scrape it from supported job sites.</em>';
      return;
    }
    
    console.log('✅ Job description found, proceeding with generation');
    console.log('✅ Confirming job description content:', {
      content: existingJobDesc.substring(0, 100) + (existingJobDesc.length > 100 ? '...' : ''),
      fullLength: existingJobDesc.length
    });
    
    // Show loading state with styled status display
    resultsSection.classList.add('show');
    
    // Hide the create resume button and replace with styled status
    const createResumeBtn = document.getElementById('createResumeBtn');
    const createButtonsContainer = createResumeBtn.parentElement;
    
    // Store original content to restore later
    createButtonsContainer.dataset.originalContent = createButtonsContainer.innerHTML;
    
    // Replace with styled status display
    createButtonsContainer.innerHTML = `
      <div style="
        padding: var(--spacing-sm) var(--spacing-md);
        width: 100%;
        font-size: var(--font-size-sm);
        font-weight: 500;
        font-family: var(--font-family);
        border: 1px solid var(--blue-subtle);
        border-radius: var(--radius-sm);
        background: var(--bg-secondary);
        color: var(--text-primary);
        letter-spacing: 0.3px;
        position: relative;
        overflow: hidden;
        backdrop-filter: blur(10px);
        border-color: var(--blue-subtle);
        box-shadow: 0 0 10px rgba(0, 255, 255, 0.15);
        text-align: center;
        cursor: default;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
      ">
        <div style="
          width: 16px;
          height: 16px;
          border: 2px solid var(--neon-blue);
          border-top: 2px solid transparent;
          border-radius: 50%;
          animation: spin 1s linear infinite;
        "></div>
        <span>🤖 Generating Tailored Resume...</span>
      </div>
    `;
    
    // Add CSS animation for spinner
    if (!document.getElementById('spinner-style')) {
      const style = document.createElement('style');
      style.id = 'spinner-style';
      style.textContent = `
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `;
      document.head.appendChild(style);
    }
    
    try {
      // Get current tab info for file naming
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const tabTitle = tab?.title || 'Job Posting';
      
      // Get user data for the API call - use saved content for current category if available
      const currentCategory = document.getElementById('resumeSelect').value;
      const savedResumeContent = getCurrentResumeContent();
      
      // Extract plain text from saved content or use defaults
      let fullExperience = 'No detailed experience provided';
      let hasValidResume = false;
      
      // If we have saved content, try to extract plain text from it
      if (savedResumeContent || uploadedResumeContent) {
        const content = savedResumeContent || uploadedResumeContent;
        
        // If it's HTML, extract plain text
        if (content.includes('<') && content.includes('>')) {
          // Create a temporary div to extract text from HTML
          const tempDiv = document.createElement('div');
          tempDiv.innerHTML = content;
          const plainText = tempDiv.textContent || tempDiv.innerText || '';
          
          // Use the plain text for experience
          fullExperience = plainText.trim() || 'No detailed experience provided';
        } else {
          // It's already plain text
          fullExperience = content;
        }
        
        // Check if we have meaningful content (not just default text)
        hasValidResume = fullExperience && 
                        fullExperience.length > 50 && 
                        fullExperience !== 'No detailed experience provided' &&
                        !fullExperience.includes('No details provided');
      }
      
      // Check if we have a valid resume before proceeding
      if (!hasValidResume) {
        // Restore the original buttons
        const createButtonsContainer = document.querySelector('.create-buttons');
        if (createButtonsContainer && createButtonsContainer.dataset.originalContent) {
          createButtonsContainer.innerHTML = createButtonsContainer.dataset.originalContent;
        }
        
        // Show warning in results section
        resultsSection.classList.add('show');
        resumePreview.innerHTML = `
          <div style="
            background: var(--bg-tertiary);
            border: 1px solid #ff6b6b;
            color: #ff6b6b;
            padding: var(--spacing-md);
            border-radius: var(--radius-sm);
            margin-bottom: var(--spacing-md);
            font-size: var(--font-size-sm);
            font-weight: 500;
            text-align: center;
            letter-spacing: 0.3px;
            box-shadow: 0 0 15px rgba(255, 107, 107, 0.2);
            backdrop-filter: blur(10px);
          ">
            <div style="font-size: 24px; margin-bottom: 8px;">⚠️</div>
            <strong>No Resume Content Found</strong><br><br>
            Before generating a tailored resume, you need to provide your actual resume content.<br><br>
            <strong>Options:</strong><br>
            • Upload a resume file using the file upload above<br>
            • Select a resume category that has content<br>
            • Add content to your resume categories<br><br>
            <em>This prevents wasting API credits on generated content.</em>
          </div>
        `;
        return;
      }
      
      // Get authentication header if user is logged in (exactly like paper2)
      let authHeader = null;
      if (auth) {
        try {
          const isUserAuthenticated = await auth.isAuthenticated();
          if (isUserAuthenticated) {
            authHeader = await auth.getAuthHeader();
            console.log('🔐 Auth header obtained:', authHeader ? 'Bearer [TOKEN]' : 'null');
          }
        } catch (error) {
          console.error('❌ Authentication error:', error);
          console.log('👤 Falling back to demo user mode');
          authHeader = null;
        }
      }
      
      // Test API connectivity first
      console.log('🔍 Testing API connectivity...');
      try {
        const testResponse = await fetch('https://sdlmyaffbnjkmzwpdwqp.supabase.co/functions/v1/tailor-resume', {
          method: 'OPTIONS'
        });
        console.log('✅ API endpoint reachable:', testResponse.status);
      } catch (error) {
        console.error('❌ API endpoint not reachable:', error);
      }
      
      // Call Supabase Edge Function
      console.log('🚀 Calling Supabase Edge Function...');
      console.log('📤 Request payload:', {
        jobDescription: existingJobDesc.substring(0, 100) + '...',
        fullExperience: fullExperience.substring(0, 50) + '...',
        tabTitle: tabTitle
      });
      
      // Prepare headers exactly like paper2
      const headers = { 
        'Content-Type': 'application/json; charset=utf-8'
      };
      
      // Add auth header if available (exactly like paper2)
      if (authHeader) {
        headers['Authorization'] = authHeader;
        console.log('🔐 Using authenticated request');
      } else {
        console.log('👤 Using demo user request (no auth token)');
      }
      
              // Smart compression based on job description length
        const originalLength = existingJobDesc.length;
        let compressedJobDesc = existingJobDesc;
        
        if (originalLength > 1500) {
            // Aggressive filtering for anything over 1500 characters - keep only resume-relevant content
            console.log('🔍 Applying aggressive resume-focused filtering for long job description...');
            
                         // Apply filters one at a time, checking length after each
             compressedJobDesc = existingJobDesc;
             
             // Filter 1: Remove EEO and diversity statements
             compressedJobDesc = compressedJobDesc
                 .replace(/equal opportunity employer.*?/gi, '')
                 .replace(/diversity.*?inclusion.*?/gi, '')
                 .replace(/we are an equal opportunity.*?/gi, '')
                 .replace(/all qualified applicants.*?/gi, '')
                 .replace(/we celebrate diversity.*?/gi, '')
                 .replace(/we are committed to.*?diversity.*?/gi, '')
                 .replace(/we are proud to be.*?employer.*?/gi, '')
                 .replace(/we do not discriminate.*?/gi, '')
                 .replace(/we provide equal employment.*?/gi, '');
             
             if (compressedJobDesc.length <= 1000) {
                 console.log('✅ Stopped after EEO filter - length:', compressedJobDesc.length);
             } else {
                 // Filter 2: Remove benefits and compensation
                 compressedJobDesc = compressedJobDesc
                     .replace(/benefits include.*?$/gi, '')
                     .replace(/compensation.*?$/gi, '')
                     .replace(/salary.*?$/gi, '')
                     .replace(/bonus.*?$/gi, '')
                     .replace(/commission.*?$/gi, '')
                     .replace(/pay rate.*?$/gi, '')
                     .replace(/hourly rate.*?$/gi, '')
                     .replace(/annual salary.*?$/gi, '')
                     .replace(/competitive pay.*?$/gi, '')
                     .replace(/competitive salary.*?$/gi, '')
                     .replace(/health insurance.*?$/gi, '')
                     .replace(/dental insurance.*?$/gi, '')
                     .replace(/vision insurance.*?$/gi, '')
                     .replace(/401k.*?$/gi, '')
                     .replace(/retirement plan.*?$/gi, '')
                     .replace(/paid time off.*?$/gi, '')
                     .replace(/vacation.*?$/gi, '')
                     .replace(/sick leave.*?$/gi, '')
                     .replace(/holiday pay.*?$/gi, '')
                     .replace(/flexible schedule.*?$/gi, '')
                     .replace(/remote work.*?$/gi, '')
                     .replace(/work from home.*?$/gi, '')
                     .replace(/hybrid.*?$/gi, '')
                     .replace(/on-site.*?$/gi, '')
                     .replace(/work location.*?$/gi, '')
                     .replace(/work environment.*?$/gi, '');
                 
                 if (compressedJobDesc.length <= 1000) {
                     console.log('✅ Stopped after benefits filter - length:', compressedJobDesc.length);
                 } else {
                     // Filter 3: Remove application instructions
                     compressedJobDesc = compressedJobDesc
                         .replace(/how to apply.*?$/gi, '')
                         .replace(/apply online.*?$/gi, '')
                         .replace(/apply now.*?$/gi, '')
                         .replace(/submit your application.*?$/gi, '')
                         .replace(/send your resume.*?$/gi, '')
                         .replace(/email your resume.*?$/gi, '')
                         .replace(/contact us.*?$/gi, '')
                         .replace(/call us.*?$/gi, '')
                         .replace(/visit our website.*?$/gi, '')
                         .replace(/for more information.*?$/gi, '');
                     
                     if (compressedJobDesc.length <= 1000) {
                         console.log('✅ Stopped after application filter - length:', compressedJobDesc.length);
                     } else {
                         // Filter 4: Remove company culture and general statements
                         compressedJobDesc = compressedJobDesc
                             .replace(/we are looking for.*?team player.*?/gi, '')
                             .replace(/join our team.*?$/gi, '')
                             .replace(/be part of.*?$/gi, '')
                             .replace(/we offer.*?$/gi, '')
                             .replace(/we provide.*?$/gi, '')
                             .replace(/we are committed to.*?$/gi, '')
                             .replace(/we value.*?$/gi, '')
                             .replace(/we believe in.*?$/gi, '')
                             .replace(/our company.*?$/gi, '')
                             .replace(/our team.*?$/gi, '')
                             .replace(/our organization.*?$/gi, '')
                             .replace(/our mission.*?$/gi, '')
                             .replace(/our vision.*?$/gi, '')
                             .replace(/our values.*?$/gi, '');
                         
                         if (compressedJobDesc.length <= 1000) {
                             console.log('✅ Stopped after culture filter - length:', compressedJobDesc.length);
                         } else {
                             // Filter 5: Remove scheduling and availability
                             compressedJobDesc = compressedJobDesc
                                 .replace(/schedule.*?$/gi, '')
                                 .replace(/shift.*?$/gi, '')
                                 .replace(/hours.*?$/gi, '')
                                 .replace(/availability.*?$/gi, '')
                                 .replace(/full-time.*?$/gi, '')
                                 .replace(/part-time.*?$/gi, '')
                                 .replace(/temporary.*?$/gi, '')
                                 .replace(/contract.*?$/gi, '')
                                 .replace(/permanent.*?$/gi, '');
                             
                             if (compressedJobDesc.length <= 1000) {
                                 console.log('✅ Stopped after scheduling filter - length:', compressedJobDesc.length);
                             } else {
                                 // Filter 6: Remove ZipRecruiter boilerplate
                                 compressedJobDesc = compressedJobDesc
                                     .replace(/absolutely no calls please.*?/gi, '')
                                     .replace(/please do not call.*?/gi, '')
                                     .replace(/no phone calls.*?/gi, '')
                                     .replace(/please apply online only.*?/gi, '')
                                     .replace(/ziprecruiter.*?/gi, '')
                                     .replace(/powered by.*?/gi, '')
                                     .replace(/1-click apply.*?/gi, '')
                                     .replace(/save job.*?/gi, '')
                                     .replace(/report job.*?/gi, '');
                                 
                                 if (compressedJobDesc.length <= 1000) {
                                     console.log('✅ Stopped after boilerplate filter - length:', compressedJobDesc.length);
                                 } else {
                                     // Filter 7: Remove common filler words (only if still over 1000)
                                     compressedJobDesc = compressedJobDesc
                                         .replace(/\b(?:the|a|an|and|or|but|in|on|at|to|for|of|with|by|from|up|out|off|over|under|through|during|before|after|since|until|while|when|where|why|how|what|which|who|whom|whose|this|that|these|those|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|could|should|may|might|must|can|shall)\b/gi, ' ')
                                         .replace(/\b(?:you|your|we|our|us|they|them|their|he|she|it|his|her|its|me|my|mine|him|himself|herself|itself|myself|yourself|yourselves|ourselves|themselves)\b/gi, ' ')
                                         .replace(/\b(?:very|really|quite|rather|somewhat|fairly|pretty|extremely|highly|completely|totally|absolutely|definitely|certainly|surely|obviously|clearly|naturally|of course|indeed|actually|basically|essentially|fundamentally|primarily|mainly|mostly|largely|chiefly|principally|predominantly)\b/gi, ' ')
                                         .replace(/\b(?:good|great|excellent|outstanding|superior|exceptional|remarkable|notable|significant|important|essential|critical|crucial|vital|necessary|required|needed|wanted|desired|preferred|recommended|suggested|advised|encouraged|expected|anticipated|planned|scheduled|arranged|organized|coordinated)\b/gi, ' ')
                                         .replace(/\b(?:please|kindly|thank you|thanks|appreciate|grateful|welcome|invited|called|asked|requested|required|needed|wanted|looking for|seeking|searching|hiring|employing|recruiting|staffing|filling|opening|position|role|job|opportunity|career|profession|occupation|work|employment)\b/gi, ' ');
                                     
                                     console.log('✅ Applied all filters - length:', compressedJobDesc.length);
                                 }
                             }
                         }
                     }
                 }
             }
            
            // Extract only resume-relevant sections
            const resumeRelevantSections = [];
            
            // Look for job title/position
            const titleMatch = compressedJobDesc.match(/^(.*?)(?:position|role|job|opportunity|specialist|associate|manager|director|coordinator|analyst|engineer|developer|assistant|representative|clerk|technician|supervisor|lead|consultant)/i);
            if (titleMatch && titleMatch[1].trim().length > 10) {
                resumeRelevantSections.push(titleMatch[1].trim());
            }
            
            // Look for responsibilities/duties (most important for resume)
            const responsibilitiesMatch = compressedJobDesc.match(/(?:responsibilities|duties|what you'll do|key responsibilities|primary duties|main duties|essential duties|core responsibilities)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
            if (responsibilitiesMatch && responsibilitiesMatch[1]) {
                const cleanResponsibilities = responsibilitiesMatch[1].trim();
                if (cleanResponsibilities.length > 20) {
                    resumeRelevantSections.push('Responsibilities: ' + cleanResponsibilities);
                }
            }
            
            // Look for requirements/qualifications (very important for resume)
            const requirementsMatch = compressedJobDesc.match(/(?:requirements|qualifications|what you need|skills|experience|knowledge|abilities|competencies|proficiencies)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
            if (requirementsMatch && requirementsMatch[1]) {
                const cleanRequirements = requirementsMatch[1].trim();
                if (cleanRequirements.length > 20) {
                    resumeRelevantSections.push('Requirements: ' + cleanRequirements);
                }
            }
            
            // Look for education (important for resume)
            const educationMatch = compressedJobDesc.match(/(?:education|degree|certification|diploma|bachelor|master|phd|high school|college|university)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
            if (educationMatch && educationMatch[1]) {
                const cleanEducation = educationMatch[1].trim();
                if (cleanEducation.length > 20) {
                    resumeRelevantSections.push('Education: ' + cleanEducation);
                }
            }
            
            // Look for technical skills (very important for resume)
            const skillsMatch = compressedJobDesc.match(/(?:technical skills|software|programming|languages|tools|technologies|systems|platforms|applications)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
            if (skillsMatch && skillsMatch[1]) {
                const cleanSkills = skillsMatch[1].trim();
                if (cleanSkills.length > 20) {
                    resumeRelevantSections.push('Technical Skills: ' + cleanSkills);
                }
            }
            
            // If we found structured sections, use them
            if (resumeRelevantSections.length > 0) {
                compressedJobDesc = resumeRelevantSections.join('\n\n');
                console.log('✅ Extracted resume-relevant sections:', resumeRelevantSections.length);
            } else {
                // Fallback: take first 2-3 paragraphs that contain job-relevant keywords
                const paragraphs = compressedJobDesc.split('\n\n').filter(p => {
                    const lowerP = p.toLowerCase();
                    return p.trim().length > 50 && (
                        lowerP.includes('responsibilities') ||
                        lowerP.includes('duties') ||
                        lowerP.includes('requirements') ||
                        lowerP.includes('qualifications') ||
                        lowerP.includes('skills') ||
                        lowerP.includes('experience') ||
                        lowerP.includes('education') ||
                        lowerP.includes('knowledge') ||
                        lowerP.includes('abilities') ||
                        lowerP.includes('must') ||
                        lowerP.includes('should') ||
                        lowerP.includes('will') ||
                        lowerP.includes('ability to') ||
                        lowerP.includes('proficiency in') ||
                        lowerP.includes('familiarity with')
                    );
                });
                
                if (paragraphs.length > 0) {
                    compressedJobDesc = paragraphs.slice(0, 3).join('\n\n');
                    console.log('✅ Extracted job-relevant paragraphs:', paragraphs.length);
                } else {
                    // Last resort: take first 2 paragraphs
                    const allParagraphs = compressedJobDesc.split('\n\n').filter(p => p.trim().length > 50);
                    compressedJobDesc = allParagraphs.slice(0, 2).join('\n\n');
                    console.log('⚠️ Using fallback: first 2 paragraphs');
                }
            }
            
            // Final length check - be very aggressive for long descriptions
            const maxJobDescLength = originalLength > 3000 ? 1000 : 1200;
            if (compressedJobDesc.length > maxJobDescLength) {
                compressedJobDesc = compressedJobDesc.substring(0, maxJobDescLength - 100) + '...';
                console.log('⚠️ Final truncation applied to meet length limit');
            }
            
            // Safety check: if still over 1000 characters, force truncate to 1000
            if (compressedJobDesc.length > 1000) {
                console.log('⚠️ Safety truncation: forcing down to 1000 characters');
                compressedJobDesc = compressedJobDesc.substring(0, 1000) + '...';
            }
        } else {
            // No compression needed for short descriptions
            const maxJobDescLength = 1000;
            if (compressedJobDesc.length > maxJobDescLength) {
                compressedJobDesc = compressedJobDesc.substring(0, maxJobDescLength - 100) + '...';
            }
        }
        
        console.log('🗜️ Job description compression:', {
            originalLength: originalLength,
            compressedLength: compressedJobDesc.length,
            reduction: Math.round((1 - compressedJobDesc.length / originalLength) * 100) + '%'
        });
      
      console.log('📏 Job description length:', {
        original: existingJobDesc.length,
        compressed: compressedJobDesc.length,
        wasCompressed: existingJobDesc.length !== compressedJobDesc.length
      });
      
      // Get previous resume data for memory
      let lastResumeMemory = null;
      let resumeHistory = [];
      
      try {
        lastResumeMemory = await getLastResumeMemory();
        resumeHistory = await getResumeHistory();
        console.log('🧠 Resume memory loaded:', {
          hasPreviousResume: !!lastResumeMemory,
          historyCount: resumeHistory.length
        });
      } catch (error) {
        console.log('⚠️ Error loading resume memory, proceeding without it:', error.message);
        // Continue without memory - this is not critical
      }
      
      // Create the complete package exactly like paper2
      const openAIPackage = {
        jobDescription: compressedJobDesc,
        resumeId: 'demo-resume-id',
        userId: 'demo-user',
        fullExperience: fullExperience,
        resumeName: 'Demo Resume',
        tabTitle: tabTitle,
        previousResume: lastResumeMemory && lastResumeMemory.content ? lastResumeMemory.content : null,
        resumeHistory: Array.isArray(resumeHistory) ? resumeHistory.slice(-3).map(r => ({
          content: r.content || '',
          jobDescription: r.jobDescription || '',
          timestamp: r.timestamp || new Date().toISOString()
        })).filter(r => r.content && r.jobDescription) : []
      };
      
      console.log('📦 API Package:', JSON.stringify(openAIPackage, null, 2));
      
      const supabaseResponse = await fetch('https://sdlmyaffbnjkmzwpdwqp.supabase.co/functions/v1/tailor-resume', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(openAIPackage)
      });
      
      let supabaseData;
      
      if (!supabaseResponse.ok) {
        const errorData = await supabaseResponse.json();
        
        // Handle 401 authentication errors gracefully
        if (supabaseResponse.status === 401) {
          console.log('⚠️ Authentication failed (401), retrying without auth header...');
          
          // Remove auth header and retry
          const retryHeaders = { 
            'Content-Type': 'application/json; charset=utf-8'
          };
          
          const retryResponse = await fetch('https://sdlmyaffbnjkmzwpdwqp.supabase.co/functions/v1/tailor-resume', {
            method: 'POST',
            headers: retryHeaders,
            body: JSON.stringify(openAIPackage)
          });
          
          if (!retryResponse.ok) {
            const retryErrorData = await retryResponse.json();
            throw new Error(`Supabase API error: ${retryErrorData.error || retryErrorData.message || retryResponse.statusText}`);
          }
          
          supabaseData = await retryResponse.json();
          console.log('✅ Supabase response received (retry):', supabaseData);
          
          if (!supabaseData.success) {
            throw new Error(supabaseData.error || 'Failed to generate resume');
          }
        } else {
          throw new Error(`Supabase API error: ${errorData.error || errorData.message || supabaseResponse.statusText}`);
        }
      } else {
        supabaseData = await supabaseResponse.json();
        console.log('✅ Supabase response received:', supabaseData);
        
        if (!supabaseData.success) {
          throw new Error(supabaseData.error || 'Failed to generate resume');
        }
      }
      
      // Generate PDFs using Vercel service
      console.log('📄 Generating PDFs...');
      const resumePDF = await generatePDFFromHTML(supabaseData.resumeHTML, supabaseData.resumeFileName);
      const coverLetterPDF = await generatePDFFromHTML(supabaseData.coverLetterHTML, supabaseData.coverLetterFileName);
      
      // Store the generated content for later use
      window.generatedResumeHTML = supabaseData.resumeHTML;
      window.generatedCoverLetterHTML = supabaseData.coverLetterHTML;
      window.generatedResumePDF = resumePDF;
      window.generatedCoverLetterPDF = coverLetterPDF;
      window.generatedResumeFileName = supabaseData.resumeFileName;
      window.generatedCoverLetterFileName = supabaseData.coverLetterFileName;
      
      // Auto-download PDFs as soon as they're ready
      console.log('📥 Auto-downloading PDFs...');
      try {
        // Download resume PDF
        const resumeBlob = new Blob([Uint8Array.from(atob(resumePDF), c => c.charCodeAt(0))], { type: 'application/pdf' });
        const resumeUrl = URL.createObjectURL(resumeBlob);
        const resumeLink = document.createElement('a');
        resumeLink.href = resumeUrl;
        resumeLink.download = supabaseData.resumeFileName || 'Resume.pdf';
        resumeLink.click();
        URL.revokeObjectURL(resumeUrl);
        
        // Download cover letter PDF
        const coverBlob = new Blob([Uint8Array.from(atob(coverLetterPDF), c => c.charCodeAt(0))], { type: 'application/pdf' });
        const coverUrl = URL.createObjectURL(coverBlob);
        const coverLink = document.createElement('a');
        coverLink.href = coverUrl;
        coverLink.download = supabaseData.coverLetterFileName || 'CoverLetter.pdf';
        coverLink.click();
        URL.revokeObjectURL(coverUrl);
        
        console.log('✅ PDFs auto-downloaded successfully');
      } catch (error) {
        console.error('❌ Error auto-downloading PDFs:', error);
      }
      
      // Save the generated resume content to the current category
      const resumeContentToSave = supabaseData.resumeContent + '\n\n---\n\nCover Letter:\n' + supabaseData.coverLetterContent;
      saveResumeContent(resumeContentToSave);
      console.log('💾 Generated resume content saved to category:', currentCategory);
      
      // Store resume in memory for future reference
      try {
        const resumeMemory = {
          content: supabaseData.resumeContent,
          coverLetter: supabaseData.coverLetterContent,
          jobDescription: jobDescription,
          timestamp: new Date().toISOString(),
          category: currentCategory
        };
        
        // Get current history and add new resume
        let currentHistory = [];
        try {
          currentHistory = await getResumeHistory();
        } catch (error) {
          console.log('⚠️ Could not load existing history, starting fresh');
        }
        
        // Save to storage for memory
        chrome.storage.local.set({ 
          lastResumeMemory: resumeMemory,
          resumeHistory: [...currentHistory, resumeMemory].slice(-5) // Keep last 5 resumes
        });
        
        console.log('🧠 Resume stored in memory for future reference');
      } catch (error) {
        console.log('⚠️ Error storing resume in memory:', error.message);
        // Continue without storing memory - this is not critical
      }
      
      // Update credits display with fresh data from database
      await updateCreditsDisplay();
      
      // Restore the original buttons
      const createButtonsContainer = document.querySelector('.create-buttons');
      if (createButtonsContainer && createButtonsContainer.dataset.originalContent) {
        createButtonsContainer.innerHTML = createButtonsContainer.dataset.originalContent;
      }
      
      // Show success with preview
      resumePreview.innerHTML = 
        '<strong>✅ Resume Generated Successfully!</strong><br><br>' +
        '<strong>Job Description Length:</strong> ' + existingJobDesc.length + ' characters<br>' +
        '<strong>Resume Generated:</strong> ' + supabaseData.resumeFileName + '<br>' +
        '<strong>Cover Letter Generated:</strong> ' + supabaseData.coverLetterFileName + '<br><br>' +
        '<strong>Resume Preview:</strong><br>' +
        '<div style="max-height: 200px; overflow-y: auto; background: rgba(0,255,255,0.1); padding: 8px; border-radius: 4px; font-size: 11px; border: 1px solid rgba(0,255,255,0.3);">' +
        supabaseData.resumeContent.substring(0, 500) + (supabaseData.resumeContent.length > 500 ? '...' : '') +
        '</div><br><br>' +
        '<strong>Cover Letter Preview:</strong><br>' +
        '<div style="max-height: 150px; overflow-y: auto; background: rgba(0,255,255,0.1); padding: 8px; border-radius: 4px; font-size: 11px; border: 1px solid rgba(0,255,255,0.3);">' +
        supabaseData.coverLetterContent.substring(0, 300) + (supabaseData.coverLetterContent.length > 300 ? '...' : '') +
        '</div><br><br>' +
        '<strong>✅ PDFs Auto-Downloaded!</strong> Your resume and cover letter have been automatically downloaded to your computer.';
      
      // Show regenerate button
      document.getElementById('regenerateBtn').style.display = 'inline-block';
      
    } catch (error) {
      console.error('Error generating resume:', error);
      
      // Restore the original buttons
      const createButtonsContainer = document.querySelector('.create-buttons');
      if (createButtonsContainer && createButtonsContainer.dataset.originalContent) {
        createButtonsContainer.innerHTML = createButtonsContainer.dataset.originalContent;
      }
      
      // Handle specific error cases
      let errorMessage = error.message;
      let showCreditsError = false;
      
      if (error.message.includes('Authentication required') || error.message.includes('401')) {
        errorMessage = 'Please sign in to use this service.';
        showCreditsError = true;
      } else if (error.message.includes('Insufficient credits') || error.message.includes('429')) {
        errorMessage = 'You need at least 1 credit to generate a resume. Please contact admin for more credits.';
        showCreditsError = true;
      }
      
      resumePreview.innerHTML = 
        '<strong>❌ Error Generating Resume</strong><br><br>' +
        'There was an error generating your resume:<br><br>' +
        '<strong>Error:</strong> ' + errorMessage + '<br><br>' +
        '<em>Please try again or check your internet connection.</em>';
      
      // If it's a credits/auth error, also update the credits display
      if (showCreditsError) {
        await updateCreditsDisplay();
      }
    }
  });

  // Add event listener for manual text input
  const jobDescTextarea = document.getElementById('jobDesc');
  if (jobDescTextarea) {
    // Debounced input handler to detect manual edits
    let inputTimeout;
    jobDescTextarea.addEventListener('input', () => {
      clearTimeout(inputTimeout);
      inputTimeout = setTimeout(() => {
        handleManualInput();
      }, 500); // Wait 500ms after user stops typing
    });
    
    // Also handle paste events
    jobDescTextarea.addEventListener('paste', () => {
      setTimeout(() => {
        handleManualInput();
      }, 100);
    });
  }





           // Regenerate button
         document.getElementById('regenerateBtn').addEventListener('click', async () => {
           const resumePreview = document.getElementById('resumePreview');
           const jobDescTextarea = document.getElementById('jobDesc');
           
           const existingJobDesc = jobDescTextarea.value.trim();
           
           if (!existingJobDesc) {
             resumePreview.innerHTML = 
               '<strong>❌ No Job Description Found</strong><br><br>' +
               'Please enter a job description in the text area above to regenerate the resume.';
             return;
           }
           
           // Show loading state
           resumePreview.innerHTML = '<strong>🔄 Regenerating Resume...</strong><br><br>Creating an alternative version with different focus areas...';
           
           try {
             // Get current tab info for file naming
             const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
             const tabTitle = tab?.title || 'Job Posting';
             
             // Get user data for the API call
             const userPitch = uploadedResumeContent || 'Experienced professional seeking new opportunities';
             const fullExperience = uploadedResumeContent || 'No detailed experience provided';
             
             // Get auth token if available
             let authToken = null;
             if (auth) {
               authToken = await auth.getAccessToken();
             }
             
             // Call Supabase Edge Function with regeneration flag
             console.log('🔄 Calling Supabase Edge Function for regeneration...');
             const supabaseResponse = await fetch('https://sdlmyaffbnjkmzwpdwqp.supabase.co/functions/v1/tailor-resume', {
               method: 'POST',
               headers: {
                 'Content-Type': 'application/json',
                 'Authorization': authToken ? `Bearer ${authToken}` : '',
               },
               body: JSON.stringify({
                 jobDescription: existingJobDesc,
                 userPitch: userPitch,
                 fullExperience: fullExperience,
                 tabTitle: tabTitle,
                 regenerate: true // Flag for alternative version
               })
             });
             
             if (!supabaseResponse.ok) {
               const errorData = await supabaseResponse.json();
               throw new Error(`Supabase API error: ${errorData.error || errorData.message || supabaseResponse.statusText}`);
             }
             
             const supabaseData = await supabaseResponse.json();
             console.log('✅ Regeneration response received:', supabaseData);
             
             if (!supabaseData.success) {
               throw new Error(supabaseData.error || 'Failed to regenerate resume');
             }
             
             // Generate PDFs using Vercel service
             console.log('📄 Generating regenerated PDFs...');
             const resumePDF = await generatePDFFromHTML(supabaseData.resumeHTML, supabaseData.resumeFileName);
             const coverLetterPDF = await generatePDFFromHTML(supabaseData.coverLetterHTML, supabaseData.coverLetterFileName);
             
             // Store the regenerated content
             window.generatedResumeHTML = supabaseData.resumeHTML;
             window.generatedCoverLetterHTML = supabaseData.coverLetterHTML;
             window.generatedResumePDF = resumePDF;
             window.generatedCoverLetterPDF = coverLetterPDF;
             window.generatedResumeFileName = supabaseData.resumeFileName;
             window.generatedCoverLetterFileName = supabaseData.coverLetterFileName;
             
             // Auto-download regenerated PDFs
             console.log('📥 Auto-downloading regenerated PDFs...');
             try {
               // Download resume PDF
               const resumeBlob = new Blob([Uint8Array.from(atob(resumePDF), c => c.charCodeAt(0))], { type: 'application/pdf' });
               const resumeUrl = URL.createObjectURL(resumeBlob);
               const resumeLink = document.createElement('a');
               resumeLink.href = resumeUrl;
               resumeLink.download = supabaseData.resumeFileName || 'Resume_Alternative.pdf';
               resumeLink.click();
               URL.revokeObjectURL(resumeUrl);
               
               // Download cover letter PDF
               const coverBlob = new Blob([Uint8Array.from(atob(coverLetterPDF), c => c.charCodeAt(0))], { type: 'application/pdf' });
               const coverUrl = URL.createObjectURL(coverBlob);
               const coverLink = document.createElement('a');
               coverLink.href = coverUrl;
               coverLink.download = supabaseData.coverLetterFileName || 'CoverLetter_Alternative.pdf';
               coverLink.click();
               URL.revokeObjectURL(coverUrl);
               
               console.log('✅ Regenerated PDFs auto-downloaded successfully');
             } catch (error) {
               console.error('❌ Error auto-downloading regenerated PDFs:', error);
             }
             
             // Show success with preview
           resumePreview.innerHTML = 
               '<strong>✅ Alternative Version Generated!</strong><br><br>' +
             '<strong>Key Changes in This Version:</strong><br>' +
               '• Different focus areas and skill emphasis<br>' +
               '• Alternative professional summary<br>' +
               '• Restructured experience presentation<br>' +
               '• Varied achievement highlights<br><br>' +
               '<strong>Resume Preview:</strong><br>' +
               '<div style="max-height: 200px; overflow-y: auto; background: rgba(0,255,255,0.1); padding: 8px; border-radius: 4px; font-size: 11px; border: 1px solid rgba(0,255,255,0.3);">' +
               supabaseData.resumeContent.substring(0, 500) + (supabaseData.resumeContent.length > 500 ? '...' : '') +
               '</div><br><br>' +
               '<strong>Cover Letter Preview:</strong><br>' +
               '<div style="max-height: 150px; overflow-y: auto; background: rgba(0,255,255,0.1); padding: 8px; border-radius: 4px; font-size: 11px; border: 1px solid rgba(0,255,255,0.3);">' +
               supabaseData.coverLetterContent.substring(0, 300) + (supabaseData.coverLetterContent.length > 300 ? '...' : '') +
               '</div><br><br>' +
               '<strong>✅ Alternative PDFs Auto-Downloaded!</strong><br><br>' +
             '<em>This gives you multiple options to choose from for different applications!</em>';
             
             // Update credits display with fresh data from database
             await updateCreditsDisplay();
             
           } catch (error) {
             console.error('Error regenerating resume:', error);
             resumePreview.innerHTML = 
               '<strong>❌ Error Regenerating Resume</strong><br><br>' +
               'There was an error generating the alternative version:<br><br>' +
               '<strong>Error:</strong> ' + error.message + '<br><br>' +
               '<em>Please try again or check your internet connection.</em>';
           }
         });

         // Refill Credits button
         document.getElementById('refillCreditsBtn').addEventListener('click', async () => {
           // Show temporary success message
           const creditsAmount = document.getElementById('creditsAmount');
           const originalText = creditsAmount.textContent;
           creditsAmount.textContent = '+50 Credits!';
           creditsAmount.style.color = '#00ff00';
           
           // Update credits from database
           await updateCreditsDisplay();
           
           setTimeout(() => {
             creditsAmount.textContent = originalText;
             creditsAmount.style.color = '';
           }, 1500);
         });

         // Barbie Mode toggle button
         document.getElementById('barbieModeBtn').addEventListener('click', () => {
           const body = document.body;
           const barbieBtn = document.getElementById('barbieModeBtn');
           
           if (body.classList.contains('barbie-mode')) {
             // Switch back to cyberpunk mode
             body.classList.remove('barbie-mode');
             barbieBtn.classList.remove('active');
             chrome.storage.local.set({ barbieMode: false });
           } else {
             // Switch to barbie mode
             body.classList.add('barbie-mode');
             barbieBtn.classList.add('active');
             chrome.storage.local.set({ barbieMode: true });
           }
         });

         // Authentication Event Handlers
         const authSection = document.getElementById('authSection');
         const loginBtn = document.getElementById('loginBtn');
         const closeAuthBtn = document.getElementById('closeAuthBtn');
         const signInTab = document.getElementById('signInTab');
         const signUpTab = document.getElementById('signUpTab');
         const signInForm = document.getElementById('signInForm');
         const signUpForm = document.getElementById('signUpForm');
         const signInBtn = document.getElementById('signInBtn');
         const signUpBtn = document.getElementById('signUpBtn');
         const authMessage = document.getElementById('authMessage');

         // Debug: Check if elements are found
         console.log('🔍 Auth elements found:', {
           loginBtn: !!loginBtn,
           authSection: !!authSection,
           closeAuthBtn: !!closeAuthBtn,
           signInTab: !!signInTab,
           signUpTab: !!signUpTab,
           signInForm: !!signInForm,
           signUpForm: !!signUpForm,
           signInBtn: !!signInBtn,
           signUpBtn: !!signUpBtn,
           authMessage: !!authMessage
         });

         // Test if buttons are clickable by adding a simple test
         if (loginBtn) {
           loginBtn.style.cursor = 'pointer';
           loginBtn.style.pointerEvents = 'auto';
         }
         if (signInBtn) {
           signInBtn.style.cursor = 'pointer';
           signInBtn.style.pointerEvents = 'auto';
         }

         // Set initial login button handler
         loginBtn.onclick = handleSignIn;

         // Close auth section
         closeAuthBtn.addEventListener('click', () => {
           authSection.style.display = 'none';
           loginBtn.style.display = 'block';
           authMessage.textContent = '';
           authMessage.className = 'auth-message';
           // Update button state based on current auth status
           updateAuthUI();
         });

         // Tab switching
         signInTab.addEventListener('click', () => {
           signInTab.classList.add('active');
           signUpTab.classList.remove('active');
           signInForm.style.display = 'flex';
           signUpForm.style.display = 'none';
           authMessage.textContent = '';
           authMessage.className = 'auth-message';
         });

         signUpTab.addEventListener('click', () => {
           signUpTab.classList.add('active');
           signInTab.classList.remove('active');
           signUpForm.style.display = 'flex';
           signInForm.style.display = 'none';
           authMessage.textContent = '';
           authMessage.className = 'auth-message';
         });

         // Sign In
         signInBtn.addEventListener('click', async () => {
           console.log('🔐 Sign In button clicked');
           const email = document.getElementById('signInEmail').value;
           const password = document.getElementById('signInPassword').value;

           if (!email || !password) {
             showAuthMessage('Please enter both email and password', 'error');
             return;
           }

           try {
             signInBtn.textContent = 'Signing In...';
             signInBtn.disabled = true;

             if (!auth) {
               await initAuth();
             }

             const result = await auth.signIn(email, password);
             showAuthMessage('Successfully signed in!', 'success');
             
             // Update UI
             setTimeout(() => {
               authSection.style.display = 'none';
               loginBtn.style.display = 'block';
               updateAuthUI();
             }, 1500);

           } catch (error) {
             showAuthMessage(error.message || 'Sign in failed', 'error');
           } finally {
             signInBtn.textContent = 'Sign In';
             signInBtn.disabled = false;
           }
         });

         // Sign Up
         signUpBtn.addEventListener('click', async () => {
           const email = document.getElementById('signUpEmail').value;
           const password = document.getElementById('signUpPassword').value;

           if (!email || !password) {
             showAuthMessage('Please enter both email and password', 'error');
             return;
           }

           if (password.length < 6) {
             showAuthMessage('Password must be at least 6 characters', 'error');
             return;
           }

           try {
             signUpBtn.textContent = 'Signing Up...';
             signUpBtn.disabled = true;

             if (!auth) {
               await initAuth();
             }

             const result = await auth.signUp(email, password);
             
             if (result.requiresEmailConfirmation) {
               showAuthMessage('Please check your email to verify your account before signing in.', 'success');
             } else {
               showAuthMessage('Successfully signed up and signed in!', 'success');
               setTimeout(() => {
                 authSection.style.display = 'none';
                 loginBtn.style.display = 'block';
                 updateAuthUI();
               }, 1500);
             }

           } catch (error) {
             showAuthMessage(error.message || 'Sign up failed', 'error');
           } finally {
             signUpBtn.textContent = 'Sign Up';
             signUpBtn.disabled = false;
           }
         });

         // Helper function to show auth messages
         function showAuthMessage(message, type) {
           authMessage.textContent = message;
           authMessage.className = `auth-message ${type}`;
         }
       };

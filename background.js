// Background script for JobTaylor extension
// Handles tab changes and auto-scraping

console.log('🔄 Background script loaded');

// Track the last scraped URL to avoid duplicate scraping
let lastScrapedUrl = '';

// Listen for tab updates
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  // Only trigger on completed navigation to job sites
  if (changeInfo.status === 'complete' && tab.url) {
    const url = tab.url.toLowerCase();
    
    // Check if this is a job site we want to auto-scrape
    if (isJobSite(url) && url !== lastScrapedUrl) {
      console.log('🔄 Tab updated to job site:', url);
      lastScrapedUrl = url;
      
      // Wait a bit for the page to fully load
      setTimeout(() => {
        triggerAutoScrape(tabId);
      }, 2000);
    }
  }
});

// Listen for tab activation (when user switches tabs)
chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    if (tab.url && isJobSite(tab.url.toLowerCase())) {
      console.log('🔄 Tab activated on job site:', tab.url);
      lastScrapedUrl = tab.url.toLowerCase();
      
      // Trigger auto-scrape after a short delay
      setTimeout(() => {
        triggerAutoScrape(tab.id);
      }, 1000);
    }
  });
});

// Function to check if URL is a job site
function isJobSite(url) {
  const jobSites = [
    'ziprecruiter.com',
    'indeed.com',
    'linkedin.com/jobs',
    'glassdoor.com/job',
    'monster.com',
    'careerbuilder.com',
    'simplyhired.com',
    'dice.com',
    'angel.co/jobs',
    'stackoverflow.com/jobs',
    'github.com/jobs',
    'remote.co',
    'weworkremotely.com',
    'flexjobs.com'
  ];
  
  return jobSites.some(site => url.includes(site));
}

// Function to trigger auto-scrape
async function triggerAutoScrape(tabId) {
  try {
    console.log('🔍 Triggering auto-scrape for tab:', tabId);
    
    // Send message to content script to extract job description
    const response = await chrome.tabs.sendMessage(tabId, { 
      action: 'extractJobDescription',
      autoScrape: true 
    });
    
    if (response && response.success && response.jobDescription) {
      console.log('✅ Auto-scrape successful:', response.jobDescription.length, 'characters');
      
      // Store the scraped job description for the popup to access
      chrome.storage.local.set({ 
        jobText: response.jobDescription,
        lastScrapedUrl: lastScrapedUrl,
        lastScrapedTime: new Date().toISOString()
      });
    } else {
      console.log('⚠️ Auto-scrape returned no content');
    }
  } catch (error) {
    console.log('❌ Auto-scrape failed:', error.message);
  }
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getLastScrapedData') {
    chrome.storage.local.get(['jobText', 'lastScrapedUrl', 'lastScrapedTime'], (result) => {
      sendResponse({
        jobDescription: result.jobText || '',
        lastScrapedUrl: result.lastScrapedUrl || '',
        lastScrapedTime: result.lastScrapedTime || ''
      });
    });
    return true; // Keep message channel open for async response
  }
});

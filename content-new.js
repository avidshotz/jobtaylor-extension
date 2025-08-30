// content-new.js - Job description extraction for Rezlie extension

console.log('🔧 Rezlie content script loaded on:', window.location.href);
window.rezlieContentScriptLoaded = true;

// Check if this page should be processed for job description extraction
function shouldProcessPage() {
    const currentUrl = window.location.href;
    
    // Skip Supabase dashboard pages to avoid React conflicts
    if (currentUrl.includes('supabase.com/dashboard')) {
        console.log('🔧 Skipping Supabase dashboard page to avoid React conflicts');
        return false;
    }
    
    // Skip other non-job-related pages
    if (currentUrl.includes('supabase.com') && !currentUrl.includes('job')) {
        console.log('🔧 Skipping non-job Supabase page');
        return false;
    }
    
    // Process ZipRecruiter pages
    if (currentUrl.includes('ziprecruiter.com')) {
        console.log('🔧 Processing ZipRecruiter page for job description extraction');
        return true;
    }
    
    // Process other job sites (add more as needed)
    if (currentUrl.includes('indeed.com') || 
        currentUrl.includes('linkedin.com/jobs') ||
        currentUrl.includes('glassdoor.com') ||
        currentUrl.includes('monster.com')) {
        console.log('🔧 Processing job site page for job description extraction');
        return true;
    }
    
    // For other pages, check if they contain job-related content
    const hasJobContent = document.body && (
        document.body.textContent.toLowerCase().includes('job description') ||
        document.body.textContent.toLowerCase().includes('responsibilities') ||
        document.body.textContent.toLowerCase().includes('requirements') ||
        document.body.textContent.toLowerCase().includes('qualifications')
    );
    
    if (hasJobContent) {
        console.log('🔧 Page contains job-related content, processing for extraction');
        return true;
    }
    
    console.log('🔧 Page not relevant for job description extraction, skipping');
    return false;
}

// Extract job description from ZipRecruiter search results page
function extractZipRecruiterJobDescription() {
    console.log('🔍 Extracting job description from ZipRecruiter...');
    
    // Analyze the current page
    const pageAnalysis = {
        jobCardsFound: document.querySelectorAll('[id^="job-card-"]').length,
        isSearchResultsPage: window.location.href.includes('/jobs-search'),
        isSearchPageByUrl: window.location.href.includes('/jobs-search'),
        hasSearchResults: document.querySelectorAll('[id^="job-card-"]').length > 0,
        currentUrl: window.location.href
    };
    
    console.log('🔍 Page analysis:', pageAnalysis);
    
    // Check if we're on a search results page
    if (pageAnalysis.isSearchResultsPage && pageAnalysis.hasSearchResults) {
        console.log('ZipRecruiter: On search results page, looking for visible job description');
        console.log('💡 Tip: If no job description is found, click on a specific job listing first to view its details');
        
        // Look for currently visible job description in modal
        return extractFromVisibleModal();
    }
    
    // If not on search results page, try to extract from current page
    return extractFromCurrentPage();
}

// Extract job description with retry mechanism
function extractWithRetry() {
    console.log('🔍 Extracting job description from ZipRecruiter (with retry)...');
    
    let result = extractZipRecruiterJobDescription();
    
    // If no result and we're on a search page, wait and retry
    if (!result && window.location.href.includes('/jobs-search')) {
        console.log('⏳ No job description found, waiting for page to load and retrying...');
        setTimeout(() => {
            result = extractZipRecruiterJobDescription();
            if (result) {
                console.log('✅ Found job description on retry');
                return result;
            } else {
                console.log('❌ Still no job description found on retry');
                return null;
            }
        }, 2000);
        return null;
    }
    
    return result;
}

// Extract from currently visible modal
function extractFromVisibleModal() {
        console.log('ZipRecruiter: Looking for currently visible job description...');
        
    // Look for visible modal with job description
    const visibleModals = document.querySelectorAll('[data-zds-component="modal"][style*="visibility: visible"]');
    
    for (const modal of visibleModals) {
        // Look for job description heading
        const jobDescHeading = modal.querySelector('h2[class*="text-header-sm"]');
        
        // Check if the heading contains "Job description"
        if (jobDescHeading && jobDescHeading.textContent.toLowerCase().includes('job description')) {
            // Find the content div that follows the heading
            const contentDiv = jobDescHeading.nextElementSibling;
            
            if (contentDiv && contentDiv.textContent) {
                const jobDescription = contentDiv.textContent.trim();
                
                if (jobDescription.length > 100) {
                    console.log('ZipRecruiter: Found job description in visible modal');
                    console.log('ZipRecruiter: Raw extracted text length:', jobDescription.length);
                    console.log('ZipRecruiter: Raw extracted text preview:', jobDescription.substring(0, 200) + '...');
                    
                    // Clean and filter the text
                    const filteredText = cleanJobDescription(jobDescription);
                    console.log('ZipRecruiter: Filtered text length:', filteredText.length);
                    console.log('ZipRecruiter: Filtered text preview:', filteredText.substring(0, 200) + '...');
                    
                    // Apply compression if needed
                    const finalText = typeof compressJobDescription === 'function' 
                        ? compressJobDescription(filteredText, filteredText.length)
                        : filteredText;
                    console.log('ZipRecruiter: Final extracted length:', finalText.length);
                    console.log('ZipRecruiter: Final extracted preview:', finalText.substring(0, 200) + '...');
                    
                    return finalText;
                }
            }
        }
    }
    
    // If no modal found, try alternative selectors
    return extractFromAlternativeSelectors();
}

// Extract from alternative selectors when modal is not found
function extractFromAlternativeSelectors() {
    console.log('ZipRecruiter: Trying alternative selectors...');
    
    // First, try to find the main job description container
    const mainSelectors = [
        'div[class*="text-primary"][class*="whitespace-pre-line"]',
        'div[class*="wrap-anywhere"]',
        'div[class*="list-disc"]',
        'div[class*="list-outside"]'
    ];
    
    for (const selector of mainSelectors) {
        const elements = document.querySelectorAll(selector);
        
        for (const element of elements) {
            const text = element.textContent.trim();
            
            // Check if this element contains job description content
            if (text.length > 500 && (
                text.toLowerCase().includes('about the position') ||
                text.toLowerCase().includes('responsibilities') ||
                text.toLowerCase().includes('duties') ||
                text.toLowerCase().includes('requirements') ||
                text.toLowerCase().includes('qualifications') ||
                text.toLowerCase().includes('matrix provider') ||
                text.toLowerCase().includes('nurse practitioner')
            )) {
                console.log('ZipRecruiter: Found job description using selector:', selector);
                console.log('ZipRecruiter: Raw extracted text length:', text.length);
                console.log('ZipRecruiter: Raw extracted text preview:', text.substring(0, 200) + '...');
                
                // Extract only the relevant sections
                const relevantText = extractRelevantSections(text);
                if (relevantText) {
                    console.log('ZipRecruiter: Relevant sections extracted length:', relevantText.length);
                    console.log('ZipRecruiter: Relevant sections preview:', relevantText.substring(0, 200) + '...');
                    
                    // Clean and filter the text
                    const filteredText = cleanJobDescription(relevantText);
                    console.log('ZipRecruiter: Filtered text length:', filteredText.length);
                    console.log('ZipRecruiter: Filtered text preview:', filteredText.substring(0, 200) + '...');
                    
                    // Apply compression if needed
                    const finalText = typeof compressJobDescription === 'function' 
                        ? compressJobDescription(filteredText, filteredText.length)
                        : filteredText;
                    console.log('ZipRecruiter: Final extracted length:', finalText.length);
                    console.log('ZipRecruiter: Final extracted preview:', finalText.substring(0, 200) + '...');
                    
                    return finalText;
                }
            }
        }
    }
    
    console.log('ZipRecruiter: No job description found using alternative selectors');
            return null;
        }
        
// Extract only relevant sections from the full text
function extractRelevantSections(text) {
    const sections = [];
    
    // Split text into paragraphs
    const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 20);
    
    for (const paragraph of paragraphs) {
        const cleanParagraph = paragraph.trim();
        
        // Include paragraphs that contain relevant content
        if (cleanParagraph.toLowerCase().includes('about the position') ||
            cleanParagraph.toLowerCase().includes('responsibilities') ||
            cleanParagraph.toLowerCase().includes('duties') ||
            cleanParagraph.toLowerCase().includes('requirements') ||
            cleanParagraph.toLowerCase().includes('qualifications') ||
            cleanParagraph.toLowerCase().includes('matrix provider') ||
            cleanParagraph.toLowerCase().includes('nurse practitioner') ||
            cleanParagraph.toLowerCase().includes('must haves') ||
            cleanParagraph.toLowerCase().includes('essential functions') ||
            cleanParagraph.toLowerCase().includes('job duties') ||
            cleanParagraph.toLowerCase().includes('key responsibilities')) {
            
            sections.push(cleanParagraph);
        }
    }
    
    // If we found relevant sections, return them
    if (sections.length > 0) {
        return sections.join('\n\n');
    }
    
    // If no specific sections found, return the first few substantial paragraphs
    return paragraphs.slice(0, 5).join('\n\n');
}

// Extract from current page (fallback)
function extractFromCurrentPage() {
    console.log('ZipRecruiter: Extracting from current page...');
    
    // Try to find job description in the current page content
    const possibleSelectors = [
        'div[class*="description"]',
        'div[class*="content"]',
        'section[class*="description"]',
        'article[class*="description"]',
        'div[class*="text-primary"]'
    ];
    
    for (const selector of possibleSelectors) {
            const elements = document.querySelectorAll(selector);
        
            for (const element of elements) {
            const text = element.textContent.trim();
            
            if (text.length > 200 && (
                text.toLowerCase().includes('responsibilities') ||
                text.toLowerCase().includes('duties') ||
                text.toLowerCase().includes('requirements') ||
                text.toLowerCase().includes('qualifications')
            )) {
                console.log('ZipRecruiter: Found job description on current page');
                return cleanJobDescription(text);
            }
        }
    }
    
    console.log('ZipRecruiter: No job description found on current page');
        return null;
    }

// Clean job description text
function cleanJobDescription(text) {
    if (!text) return '';
    
    return text
        .replace(/\s+/g, ' ')
        .replace(/\n\s*\n/g, '\n')
        .trim();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📨 Received message:', request);
    
    if (request.action === 'extractJobDescription') {
        try {
            // Check if this page should be processed
            if (!shouldProcessPage()) {
                console.log('🔧 Page not suitable for job description extraction');
                sendResponse({ 
                    success: false, 
                    error: 'This page is not suitable for job description extraction. Please navigate to a job listing page.' 
                });
                return true;
            }
            
            console.log('🔍 Starting job description extraction...');
            console.log('🔍 compressJobDescription function available:', typeof compressJobDescription === 'function');
            
            const result = extractWithRetry();
            
            if (result) {
                console.log('✅ Extracted job description:', result.substring(0, 200) + '...');
                sendResponse({ success: true, jobDescription: result });
            } else {
                console.log('❌ Failed to extract job description');
                sendResponse({ success: false, error: 'No job description found on this page. Make sure you\'re on a job detail page.' });
            }
        } catch (error) {
            console.error('❌ Error extracting job description:', error);
            sendResponse({ success: false, error: 'Error extracting job description: ' + error.message });
        }
    }
        
        return true; // Keep the message channel open for async response
});

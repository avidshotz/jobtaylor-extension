// content.js - Job description extraction for Rezlie extension

console.log('🔧 Rezlie content script loaded on:', window.location.href);
window.rezlieContentScriptLoaded = true;

// Extract job description from ZipRecruiter search results page
function extractFromZipRecruiter() {
    console.log('🔍 Extracting job description from ZipRecruiter...');
    
    // Check if we're on a search results page or job detail page
    const jobCards = document.querySelectorAll('[data-testid="jobCard"], .jobCard, .job-card, .search-result, .job-listing');
    const isSearchResultsPage = jobCards.length > 5;
    
    // Additional checks for search results page
    const isSearchPageByUrl = window.location.href.includes('/jobs-search') || 
                             window.location.href.includes('?search=') || 
                             window.location.href.includes('&page=');
    const hasSearchResults = document.querySelectorAll('[data-testid="serp"], .serp, .search-results, .job-results').length > 0;
    
    console.log('🔍 Page analysis:', {
        jobCardsFound: jobCards.length,
        isSearchResultsPage: isSearchResultsPage,
        isSearchPageByUrl: isSearchPageByUrl,
        hasSearchResults: hasSearchResults,
        currentUrl: window.location.href
    });
    
    // Determine if this is a search results page
    const isActuallySearchResults = isSearchResultsPage || (isSearchPageByUrl && hasSearchResults);
    
    if (isActuallySearchResults) {
        console.log('ZipRecruiter: On search results page, looking for visible job description');
        console.log('💡 Tip: If no job description is found, click on a specific job listing first to view its details');
        return extractFromSearchResultsPage();
    } else {
        console.log('ZipRecruiter: On job detail page, using standard extraction');
        return extractFromJobDetailPage();
    }
}

// Extract job title from the page
function extractJobTitle() {
    console.log('🔍 Extracting job title...');
    
    // Try common job title selectors
    const titleSelectors = [
        '[data-testid="jobTitle"]',
        '[data-testid="job-title"]',
        '.jobTitle',
        '.job-title',
        '.job-header-title',
        '.job-details-title',
        'h1[class*="job"]',
        'h2[class*="job"]',
        'h1[class*="title"]',
        'h2[class*="title"]',
        '[class*="job-title"]',
        '[class*="jobTitle"]',
        'h1',
        'h2'
    ];
    
    for (const selector of titleSelectors) {
        const elements = document.querySelectorAll(selector);
        for (const element of elements) {
            const text = element.innerText || element.textContent;
            if (text && text.trim().length > 3 && text.trim().length < 100) {
                // Skip if it looks like navigation or other non-job titles
                if (!text.toLowerCase().includes('jobs') && 
                    !text.toLowerCase().includes('search') &&
                    !text.toLowerCase().includes('results') &&
                    !text.toLowerCase().includes('apply') &&
                    !text.toLowerCase().includes('save') &&
                    !text.toLowerCase().includes('report')) {
                    console.log('✅ Found job title:', text.trim());
                    return text.trim();
                }
            }
        }
    }
    
    console.log('❌ No job title found');
    return null;
}

// Extract job description with retry mechanism
async function extractFromZipRecruiterWithRetry() {
    console.log('🔍 Extracting job description from ZipRecruiter (with retry)...');
    
    // Extract job title first
    const jobTitle = extractJobTitle();
    
    // First attempt
    let result = extractFromZipRecruiter();
    
    // If no result and we're on a search page, wait a bit and try again
    if (!result && window.location.href.includes('/jobs-search')) {
        console.log('⏳ No job description found, waiting for page to load and retrying...');
        await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds
        
        result = extractFromZipRecruiter();
    }
    
    // Return both job title and description
    return {
        jobTitle: jobTitle,
        jobDescription: result
    };
}

// Extract from search results page (what user is currently looking at)
function extractFromSearchResultsPage() {
    try {
        console.log('ZipRecruiter: Looking for currently visible job description...');
        
        // First, try to extract from the js_variables script tag (most reliable for ZipRecruiter)
        console.log('ZipRecruiter: Trying to extract from js_variables script...');
        const jsVariablesScript = document.getElementById('js_variables');
        if (jsVariablesScript) {
            try {
                const jsData = JSON.parse(jsVariablesScript.textContent);
                console.log('ZipRecruiter: Found js_variables data');
                
                // Look for job description in various possible paths
                let jobDescription = null;
                
                // Check common paths where job description might be stored
                const possiblePaths = [
                    'getJobDetailsResponse.jobDetails.htmlFullDescription',
                    'getJobDetailsResponse.jobDetails.description',
                    'jobDetails.htmlFullDescription', 
                    'jobDetails.description',
                    'job.description',
                    'job.htmlDescription',
                    'htmlFullDescription',
                    'description'
                ];
                
                // Helper function to get nested object properties
                function getNestedProperty(obj, path) {
                    return path.split('.').reduce((current, key) => {
                        return current && current[key] !== undefined ? current[key] : null;
                    }, obj);
                }
                
                for (const path of possiblePaths) {
                    const value = getNestedProperty(jsData, path);
                    if (value && typeof value === 'string' && value.length > 50) {
                        console.log(`ZipRecruiter: Found job description at path: ${path}`);
                        jobDescription = value;
                        break;
                    }
                }
                
                if (jobDescription) {
                    // Clean HTML tags and extract text
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = jobDescription;
                    const cleanText = tempDiv.textContent || tempDiv.innerText || '';
                    
                    console.log('ZipRecruiter: Raw extracted text length:', cleanText.length);
                    console.log('ZipRecruiter: Raw extracted text preview:', cleanText.substring(0, 300) + '...');
                    
                    // Check if the extracted text is too short (likely just a preview)
                    if (cleanText.length < 200) {
                        console.log('ZipRecruiter: Extracted text is too short, likely just a preview');
                        console.log('💡 Tip: Click on a specific job listing to expand it and view the full description, then try scraping again.');
                        return null;
                    }
                    
                    // Filter out common ZipRecruiter boilerplate text
                    const filteredText = cleanText
                        .replace(/Absolutely no calls please\./gi, '')
                        .replace(/Please do not call the office\./gi, '')
                        .replace(/No phone calls please\./gi, '')
                        .replace(/Please apply online only\./gi, '')
                        .replace(/Apply online at.*?\./gi, '')
                        .replace(/Visit our website.*?\./gi, '')
                        .replace(/For more information.*?\./gi, '')
                        .replace(/ZipRecruiter, Inc\./gi, '')
                        .replace(/Powered by ZipRecruiter/gi, '')
                        .replace(/1-click apply/gi, '')
                        .replace(/Apply now/gi, '')
                        .replace(/Save job/gi, '')
                        .replace(/Report job/gi, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                    
                    console.log('ZipRecruiter: Filtered text length:', filteredText.length);
                    console.log('ZipRecruiter: Filtered text preview:', filteredText.substring(0, 300) + '...');
                    
                    // Only apply compression if the text is substantial
                    if (filteredText.length < 300) {
                        console.log('ZipRecruiter: Filtered text is still too short, likely incomplete extraction');
                        console.log('💡 Tip: Make sure you are on a job detail page or have expanded a job listing');
                        return null;
                    }
                    
                    // Limit the description to a reasonable length to avoid token limit issues
                    const maxLength = 2000; // Reduced from 3000 to be more conservative
                    const truncatedText = filteredText.length > maxLength 
                        ? filteredText.substring(0, maxLength) + '...'
                        : filteredText;
                    
                    console.log('ZipRecruiter: Final extracted length:', truncatedText.length);
                    console.log('ZipRecruiter: Final extracted preview:', truncatedText.substring(0, 300) + '...');
                    
                    // Apply smart compression only if we have substantial content
                    const compressedText = compressJobDescription(truncatedText, truncatedText.length);
                    return cleanJobDescription(compressedText);
                }
            } catch (error) {
                console.log('ZipRecruiter: Error parsing js_variables:', error);
            }
        }
        
        // Try to find expanded job cards or currently selected jobs
        console.log('ZipRecruiter: Looking for expanded job cards or selected jobs...');
        const expandedJobCards = document.querySelectorAll('[data-testid="jobCard"][aria-expanded="true"], .jobCard[aria-expanded="true"], .job-card[aria-expanded="true"], .search-result[aria-expanded="true"], .job-listing[aria-expanded="true"]');
        const selectedJobCards = document.querySelectorAll('[data-testid="jobCard"][aria-selected="true"], .jobCard[aria-selected="true"], .job-card[aria-selected="true"], .search-result[aria-selected="true"], .job-listing[aria-selected="true"]');
        
        console.log('ZipRecruiter: Found expanded job cards:', expandedJobCards.length);
        console.log('ZipRecruiter: Found selected job cards:', selectedJobCards.length);
        
        // Look for job descriptions within expanded/selected cards
        const cardsToCheck = [...expandedJobCards, ...selectedJobCards];
        for (const card of cardsToCheck) {
            const jobDescElements = card.querySelectorAll('[class*="description"], [class*="details"], [class*="summary"], [class*="overview"]');
            for (const element of jobDescElements) {
                const text = element.innerText || element.textContent;
                if (text && text.trim().length > 100) {
                    console.log('ZipRecruiter: Found job description in expanded/selected card');
                    
                    // Filter and truncate
                    const filteredText = text
                        .replace(/Absolutely no calls please\./gi, '')
                        .replace(/Please do not call the office\./gi, '')
                        .replace(/No phone calls please\./gi, '')
                        .replace(/Please apply online only\./gi, '')
                        .replace(/Apply online at.*?\./gi, '')
                        .replace(/Visit our website.*?\./gi, '')
                        .replace(/For more information.*?\./gi, '')
                        .replace(/ZipRecruiter, Inc\./gi, '')
                        .replace(/Powered by ZipRecruiter/gi, '')
                        .replace(/1-click apply/gi, '')
                        .replace(/Apply now/gi, '')
                        .replace(/Save job/gi, '')
                        .replace(/Report job/gi, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                    
                    const maxLength = 2000;
                    const truncatedText = filteredText.length > maxLength 
                        ? filteredText.substring(0, maxLength) + '...'
                        : filteredText;
                    
                    console.log('ZipRecruiter: Preview:', truncatedText.substring(0, 200) + '...');
                    console.log('ZipRecruiter: Final length:', truncatedText.length);
                    
                    // Apply smart compression
                    const compressedText = compressJobDescription(truncatedText, truncatedText.length);
                    return cleanJobDescription(compressedText);
                }
            }
        }
        
        // Check if we're actually on a search results page with multiple job listings
        const searchIndicators = document.querySelectorAll('[data-testid="jobCard"], .jobCard, .job-card, .search-result, .job-listing');
        if (searchIndicators.length > 5) {
            console.log('ZipRecruiter: Detected search results page with multiple job cards. User should click on a specific job first.');
            console.log('💡 Tip: Click on a job listing to expand it and view the full description, then try scraping again.');
            return null;
        }
        
        // First, try to find job description using specific HTML selectors
        console.log('ZipRecruiter: Trying specific HTML selectors first...');
        const jobDescSelectors = [
            // Data test IDs (most reliable)
            '[data-testid="jobDescription"]',
            '[data-testid="job-description-section"]',
            '[data-testid="jobDetailsSection"]',
            '[data-testid="job-description"]',
            '[data-testid="description"]',
            '[data-testid="job-details"]',
            
            // Common class names
            '.jobDescriptionSection',
            '.job_description',
            '.jobDescriptionContainer',
            '.job-description-content',
            '.job-description-wrapper',
            '.job-details-content',
            '.job-details-description',
            '.job-description',
            '.job-details',
            '.description',
            '.job-content',
            '.job-body',
            '.job-info',
            '.job-summary',
            '.job-overview',
            '.job-requirements',
            '.job-responsibilities',
            '.job-qualifications',
            
            // More specific selectors
            '[class*="job-description"]',
            '[class*="job-details"]',
            '[class*="description"]',
            '[class*="job-content"]',
            '[class*="job-body"]',
            
            // ID-based selectors
            '#job-description',
            '#job-details',
            '#description',
            '#job-content',
            '#job-body',
            
            // Semantic HTML elements that might contain job descriptions
            'article[class*="job"]',
            'section[class*="job"]',
            'div[class*="job"]',
            'main[class*="job"]'
        ];
        
        for (const selector of jobDescSelectors) {
            const elements = document.querySelectorAll(selector);
            console.log(`ZipRecruiter: Trying selector "${selector}": found ${elements.length} elements`);
            
            for (const element of elements) {
                const text = element.innerText || element.textContent;
                if (text && text.trim().length > 100) {
                    // Skip if it looks like job listing cards
                    if (text.toLowerCase().includes('1-click apply') ||
                        text.toLowerCase().includes('showing') ||
                        text.toLowerCase().includes('results') ||
                        text.toLowerCase().includes('jobs in') ||
                        (text.match(/\$\d+[K]?\/[a-z]+/gi) && text.match(/\$\d+[K]?\/[a-z]+/gi).length > 3)) {
                        continue;
                    }
                    
                    // Filter and truncate the text
                    const filteredText = text
                        .replace(/Absolutely no calls please\./gi, '')
                        .replace(/Please do not call the office\./gi, '')
                        .replace(/No phone calls please\./gi, '')
                        .replace(/Please apply online only\./gi, '')
                        .replace(/Apply online at.*?\./gi, '')
                        .replace(/Visit our website.*?\./gi, '')
                        .replace(/For more information.*?\./gi, '')
                        .replace(/ZipRecruiter, Inc\./gi, '')
                        .replace(/Powered by ZipRecruiter/gi, '')
                        .replace(/1-click apply/gi, '')
                        .replace(/Apply now/gi, '')
                        .replace(/Save job/gi, '')
                        .replace(/Report job/gi, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                    
                    const maxLength = 2000;
                    const truncatedText = filteredText.length > maxLength 
                        ? filteredText.substring(0, maxLength) + '...'
                        : filteredText;
                    
                    console.log(`ZipRecruiter: Found job description using selector: ${selector}`);
                    console.log('ZipRecruiter: Preview:', truncatedText.substring(0, 200) + '...');
                    console.log('ZipRecruiter: Final length:', truncatedText.length);
                    
                    // Apply smart compression
                    const compressedText = compressJobDescription(truncatedText, truncatedText.length);
                    return cleanJobDescription(compressedText);
                }
            }
        }
        
        // Fallback: Look for job description content that's currently visible
        console.log('ZipRecruiter: No specific selectors found, trying general element search...');
        const allElements = document.querySelectorAll('p, div, section, article');
        console.log('ZipRecruiter: Found', allElements.length, 'total elements to check');
        
        let bestMatch = null;
        let bestScore = 0;
        let debugInfo = [];
        
        for (const element of allElements) {
            // Check if element is visible in viewport
            const rect = element.getBoundingClientRect();
            const isVisible = rect.top < window.innerHeight && 
                            rect.bottom > 0 && 
                            rect.left < window.innerWidth && 
                            rect.right > 0;
            
            if (!isVisible) continue;
            
            const text = element.innerText || element.textContent;
            if (!text || text.trim().length < 100) continue; // Lowered threshold to catch shorter job descriptions
            
            // Skip elements that are clearly company information sections or job listing cards
            if (text.toLowerCase().includes('working at') || 
                text.toLowerCase().includes('breakroom') ||
                text.toLowerCase().includes('most people') ||
                text.toLowerCase().includes('powered by real frontline workers') ||
                text.toLowerCase().includes('apply') ||
                text.toLowerCase().includes('save job') ||
                text.toLowerCase().includes('report') ||
                // Skip job listing cards and search results
                text.toLowerCase().includes('1-click apply') ||
                text.toLowerCase().includes('full-time') ||
                text.toLowerCase().includes('part-time') ||
                text.toLowerCase().includes('contractor') ||
                text.toLowerCase().includes('temporary') ||
                text.toLowerCase().includes('on-site') ||
                text.toLowerCase().includes('remote') ||
                text.toLowerCase().includes('hybrid') ||
                // Skip salary ranges in job cards
                text.match(/\$\d+[K]?\/[a-z]+/i) ||
                text.match(/\$\d+\.\d+[K]?\/[a-z]+/i) ||
                // Skip location patterns from job cards
                text.match(/[A-Za-z\s]+, [A-Z]{2}\s*[•·]\s*[A-Za-z\-\s]+/i) ||
                // Skip pagination and search results
                text.toLowerCase().includes('showing') ||
                text.toLowerCase().includes('results') ||
                text.toLowerCase().includes('page') ||
                text.toLowerCase().includes('jobs in') ||
                text.toLowerCase().includes('small & medium businesses') ||
                text.toLowerCase().includes('enterprise businesses') ||
                text.toLowerCase().includes('partner with us') ||
                text.toLowerCase().includes('your privacy is our priority') ||
                // Skip job titles that are just short phrases (likely from job cards)
                (text.length < 100 && !text.toLowerCase().includes('required') && 
                 !text.toLowerCase().includes('qualifications') && 
                 !text.toLowerCase().includes('responsibilities') && 
                 !text.toLowerCase().includes('duties') && 
                 !text.toLowerCase().includes('skills') && 
                 !text.toLowerCase().includes('experience') && 
                 !text.toLowerCase().includes('job description') && 
                 !text.toLowerCase().includes('overview') && 
                 !text.toLowerCase().includes('summary'))) {
                continue;
            }
            
            // Look for elements that contain job description indicators
            const jobDescKeywords = [
                'job description', 'responsibilities', 'duties', 'requirements', 
                'qualifications', 'skills', 'experience', 'education', 'overview',
                'summary', 'about', 'role', 'position', 'opportunity', 'challenge'
            ];
            
            let score = 0;
            const lowerText = text.toLowerCase();
            
            for (const keyword of jobDescKeywords) {
                if (lowerText.includes(keyword)) {
                    score += 1;
                }
            }
            
            // Bonus points for longer, more detailed content
            if (text.length > 200) score += 1;
            if (text.length > 500) score += 1;
            if (text.length > 1000) score += 1;
            
            // Penalty for very long content (likely not a job description)
            if (text.length > 5000) score -= 2;
            
            debugInfo.push({
                text: text.substring(0, 100) + '...',
                score: score,
                length: text.length
            });
            
            if (score > bestScore) {
                bestScore = score;
                bestMatch = text;
            }
        }
        
        if (bestMatch && bestScore >= 2) {
            console.log('ZipRecruiter: Debug info for potential matches:', debugInfo);
            console.log('ZipRecruiter: Found visible job description with score:', bestScore);
            
            // Filter and truncate the best match
            const filteredText = bestMatch
                .replace(/Absolutely no calls please\./gi, '')
                .replace(/Please do not call the office\./gi, '')
                .replace(/No phone calls please\./gi, '')
                .replace(/Please apply online only\./gi, '')
                .replace(/Apply online at.*?\./gi, '')
                .replace(/Visit our website.*?\./gi, '')
                .replace(/For more information.*?\./gi, '')
                .replace(/ZipRecruiter, Inc\./gi, '')
                .replace(/Powered by ZipRecruiter/gi, '')
                .replace(/1-click apply/gi, '')
                .replace(/Apply now/gi, '')
                .replace(/Save job/gi, '')
                .replace(/Report job/gi, '')
                .replace(/\s+/g, ' ')
                .trim();
            
            const maxLength = 2000;
            const truncatedText = filteredText.length > maxLength 
                ? filteredText.substring(0, maxLength) + '...'
                : filteredText;
            
            console.log('ZipRecruiter: Final length:', truncatedText.length);
            
            // Apply smart compression
            const compressedText = compressJobDescription(truncatedText, truncatedText.length);
            return cleanJobDescription(compressedText);
        }
        
        // Try fallback method
        console.log('ZipRecruiter: Trying fallback method...');
        const fallbackResult = extractFromSearchResultsPageFallback();
        if (fallbackResult) {
            return fallbackResult;
        }
        
        console.log('ZipRecruiter: No job description found');
        return null;
        
    } catch (error) {
        console.error('ZipRecruiter: Error in extractFromSearchResultsPage:', error);
        return null;
    }
}

// Fallback method for search results page
function extractFromSearchResultsPageFallback() {
    console.log('ZipRecruiter: Trying fallback method...');
    const allElements = document.querySelectorAll('p, div, section, article');
    
    for (const element of allElements) {
        const text = element.innerText || element.textContent;
        if (text && text.trim().length > 300) {
            // Skip job listing cards and search results in fallback too
            if (text.toLowerCase().includes('1-click apply') ||
                text.toLowerCase().includes('full-time') ||
                text.toLowerCase().includes('part-time') ||
                text.toLowerCase().includes('on-site') ||
                text.toLowerCase().includes('remote') ||
                text.toLowerCase().includes('hybrid') ||
                text.match(/\$\d+[K]?\/[a-z]+/i) ||
                text.match(/\$\d+\.\d+[K]?\/[a-z]+/i) ||
                text.match(/[A-Za-z\s]+, [A-Z]{2}\s*[•·]\s*[A-Za-z\-\s]+/i) ||
                text.toLowerCase().includes('showing') ||
                text.toLowerCase().includes('results') ||
                text.toLowerCase().includes('jobs in')) {
                continue;
            }
            
            // Check if it looks like a job description
            const isLikelyJobDesc = text.toLowerCase().includes('responsibilities') ||
                                  text.toLowerCase().includes('qualifications') ||
                                  text.toLowerCase().includes('requirements') ||
                                  text.toLowerCase().includes('duties') ||
                                  text.toLowerCase().includes('skills') ||
                                  text.toLowerCase().includes('experience') ||
                                  text.toLowerCase().includes('education') ||
                                  text.toLowerCase().includes('benefits') ||
                                  text.toLowerCase().includes('schedule') ||
                                  text.toLowerCase().includes('shift') ||
                                  text.toLowerCase().includes('job description') ||
                                  text.toLowerCase().includes('overview') ||
                                  text.toLowerCase().includes('summary') ||
                                  text.toLowerCase().includes('position') ||
                                  text.toLowerCase().includes('role') ||
                                  text.toLowerCase().includes('title') ||
                                  text.toLowerCase().includes('looking for') ||
                                  text.toLowerCase().includes('seeking') ||
                                  text.toLowerCase().includes('hiring') ||
                                  text.toLowerCase().includes('opportunity') ||
                                  text.toLowerCase().includes('join our team') ||
                                  text.toLowerCase().includes('we are looking for') ||
                                  text.toLowerCase().includes('we are seeking') ||
                                  text.toLowerCase().includes('we need') ||
                                  text.toLowerCase().includes('position available') ||
                                  text.toLowerCase().includes('job opportunity') ||
                                  text.toLowerCase().includes('career opportunity') ||
                                  text.toLowerCase().includes('remote work');
            
            const isUnwanted = text.toLowerCase().includes('working at') ||
                             text.toLowerCase().includes('breakroom') ||
                             text.toLowerCase().includes('most people') ||
                             text.toLowerCase().includes('powered by real frontline workers') ||
                             text.toLowerCase().includes('apply') ||
                             text.toLowerCase().includes('save job') ||
                             text.toLowerCase().includes('report') ||
                             text.toLowerCase().includes('showing') ||
                             text.toLowerCase().includes('results') ||
                             text.toLowerCase().includes('page') ||
                             text.toLowerCase().includes('jobs in') ||
                             text.toLowerCase().includes('small & medium businesses') ||
                             text.toLowerCase().includes('enterprise businesses') ||
                             text.toLowerCase().includes('partner with us') ||
                             text.toLowerCase().includes('your privacy is our priority');
            
            if (isLikelyJobDesc && !isUnwanted) {
                console.log('ZipRecruiter: Found job description (fallback)');
                console.log('ZipRecruiter: Preview:', text.substring(0, 200) + '...');
                
                // Filter and truncate
                const filteredText = text
                    .replace(/Absolutely no calls please\./gi, '')
                    .replace(/Please do not call the office\./gi, '')
                    .replace(/No phone calls please\./gi, '')
                    .replace(/Please apply online only\./gi, '')
                    .replace(/Apply online at.*?\./gi, '')
                    .replace(/Visit our website.*?\./gi, '')
                    .replace(/For more information.*?\./gi, '')
                    .replace(/ZipRecruiter, Inc\./gi, '')
                    .replace(/Powered by ZipRecruiter/gi, '')
                    .replace(/1-click apply/gi, '')
                    .replace(/Apply now/gi, '')
                    .replace(/Save job/gi, '')
                    .replace(/Report job/gi, '')
                    .replace(/\s+/g, ' ')
                    .trim();
                
                const maxLength = 2000;
                const truncatedText = filteredText.length > maxLength 
                    ? filteredText.substring(0, maxLength) + '...'
                    : filteredText;
                
                console.log('ZipRecruiter: Final length:', truncatedText.length);
                
                // Apply smart compression
                const compressedText = compressJobDescription(truncatedText, truncatedText.length);
                return cleanJobDescription(compressedText);
            }
        }
    }
    
    return null;
}

// Extract from job detail page
function extractFromJobDetailPage() {
    console.log('🔍 Extracting from job detail page...');
    
    // Try to get job details from window object (ZipRecruiter specific)
    if (window.getJobDetailsResponse && 
        window.getJobDetailsResponse.jobDetails &&
        window.getJobDetailsResponse.jobDetails.htmlFullDescription) {
        console.log('ZipRecruiter: Found window.getJobDetailsResponse data');
        const htmlDescription = window.getJobDetailsResponse.jobDetails.htmlFullDescription;
        
        // Clean HTML tags and extract text
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = htmlDescription;
        const cleanText = tempDiv.textContent || tempDiv.innerText || '';
        
        // Filter out common ZipRecruiter boilerplate text
        const filteredText = cleanText
            .replace(/Absolutely no calls please\./gi, '')
            .replace(/Please do not call the office\./gi, '')
            .replace(/No phone calls please\./gi, '')
            .replace(/Please apply online only\./gi, '')
            .replace(/Apply online at.*?\./gi, '')
            .replace(/Visit our website.*?\./gi, '')
            .replace(/For more information.*?\./gi, '')
            .replace(/ZipRecruiter, Inc\./gi, '')
            .replace(/Powered by ZipRecruiter/gi, '')
            .replace(/1-click apply/gi, '')
            .replace(/Apply now/gi, '')
            .replace(/Save job/gi, '')
            .replace(/Report job/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
        
        // Limit the description to a reasonable length
        const maxLength = 2000;
        const truncatedText = filteredText.length > maxLength 
            ? filteredText.substring(0, maxLength) + '...'
            : filteredText;
        
        console.log('ZipRecruiter job description found in window.getJobDetailsResponse');
        console.log('ZipRecruiter: Final length:', truncatedText.length);
        
        // Apply smart compression
        const compressedText = compressJobDescription(truncatedText, truncatedText.length);
        return cleanJobDescription(compressedText);
    }
    
    // Try specific selectors for job description content
  const selectors = [
        '[data-testid="job-description"]',
        '.job-description',
        '.job-description-content',
    '[class*="job-description"]',
    '[class*="description"]',
        '.description-content',
        '.job-details',
        '.job-details-content',
        '[data-testid="job-details"]',
        '.job-summary',
        '.job-summary-content',
        '.job-overview',
        '.job-overview-content',
        '.job-content',
        '.job-body',
        '.job-body-content',
        '.job-info',
        '.job-info-content',
        '.job-text',
        '.job-text-content',
        '.job-details-body',
        '.job-details-body-content',
        '.job-details-text',
        '.job-details-text-content',
        '.job-details-description',
        '.job-details-description-content',
        '.job-details-overview',
        '.job-details-overview-content',
        '.job-details-summary',
        '.job-details-summary-content',
        '.job-details-body-text',
        '.job-details-body-text-content',
        '.job-details-body-description',
        '.job-details-body-description-content',
        '.job-details-body-overview',
        '.job-details-body-overview-content',
        '.job-details-body-summary',
        '.job-details-body-summary-content'
    ];
    
    for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (element) {
            const text = element.innerText || element.textContent;
            if (text && text.trim().length > 100) {
                console.log(`Found job description using selector: ${selector}`);
                console.log('Preview:', text.substring(0, 200) + '...');
                
                // Filter and truncate
                const filteredText = text
                    .replace(/Absolutely no calls please\./gi, '')
                    .replace(/Please do not call the office\./gi, '')
                    .replace(/No phone calls please\./gi, '')
                    .replace(/Please apply online only\./gi, '')
                    .replace(/Apply online at.*?\./gi, '')
                    .replace(/Visit our website.*?\./gi, '')
                    .replace(/For more information.*?\./gi, '')
                    .replace(/ZipRecruiter, Inc\./gi, '')
                    .replace(/Powered by ZipRecruiter/gi, '')
                    .replace(/1-click apply/gi, '')
                    .replace(/Apply now/gi, '')
                    .replace(/Save job/gi, '')
                    .replace(/Report job/gi, '')
                    .replace(/\s+/g, ' ')
                    .trim();
                
                const maxLength = 2000;
                const truncatedText = filteredText.length > maxLength 
                    ? filteredText.substring(0, maxLength) + '...'
                    : filteredText;
                
                console.log('Final length:', truncatedText.length);
                
                // Apply smart compression
                const compressedText = compressJobDescription(truncatedText, truncatedText.length);
                return cleanJobDescription(compressedText);
            }
        }
    }
    
    // SIMPLE APPROACH: Find content between Report button and top of screen
    console.log('Using simple approach: finding content between Report button and top of screen');
    
    // Find the Report button
    const reportButton = document.querySelector('button[aria-label*="Report"], [data-testid*="report"], .report-button, [class*="report"]') || 
                        Array.from(document.querySelectorAll('button')).find(btn => btn.textContent.includes('Report'));
    
    if (reportButton) {
        console.log('Found Report button, looking for content above it');
        
        // Get all text content from the top of the page to the Report button
        const reportButtonRect = reportButton.getBoundingClientRect();
        const reportButtonTop = reportButtonRect.top;
        
        // Find all elements that are above the Report button
        const allElements = document.querySelectorAll('*');
        let contentAboveReport = [];
        
        for (const element of allElements) {
            const rect = element.getBoundingClientRect();
            if (rect.bottom <= reportButtonTop && rect.top >= 0) {
                const text = element.innerText || element.textContent;
                if (text && text.trim().length > 10) {
                    contentAboveReport.push(text.trim());
                }
            }
        }
        
        // Join all content and clean it
        const fullContent = contentAboveReport.join('\n');
        console.log('Found content above Report button, length:', fullContent.length);
        console.log('Preview:', fullContent.substring(0, 200) + '...');
        
        if (fullContent.length > 200) {
            // Filter and truncate
            const filteredText = fullContent
                .replace(/Absolutely no calls please\./gi, '')
                .replace(/Please do not call the office\./gi, '')
                .replace(/No phone calls please\./gi, '')
                .replace(/Please apply online only\./gi, '')
                .replace(/Apply online at.*?\./gi, '')
                .replace(/Visit our website.*?\./gi, '')
                .replace(/For more information.*?\./gi, '')
                .replace(/ZipRecruiter, Inc\./gi, '')
                .replace(/Powered by ZipRecruiter/gi, '')
                .replace(/1-click apply/gi, '')
                .replace(/Apply now/gi, '')
                .replace(/Save job/gi, '')
                .replace(/Report job/gi, '')
                .replace(/\s+/g, ' ')
                .trim();
            
            const maxLength = 2000;
            const truncatedText = filteredText.length > maxLength 
                ? filteredText.substring(0, maxLength) + '...'
                : filteredText;
            
            console.log('Final length:', truncatedText.length);
            
            // Apply smart compression
            const compressedText = compressJobDescription(truncatedText, truncatedText.length);
            return cleanJobDescription(compressedText);
        }
    }
    
    console.log('No job description found in job detail page');
    return null;
}

// Clean HTML description
function cleanHTMLDescription(html) {
    if (!html) return '';
    
    // Create a temporary div to parse HTML
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    
    // Get text content
    return tempDiv.innerText || tempDiv.textContent || '';
}

// Clean job description text
function cleanJobDescription(text) {
    if (!text) return '';
    
    console.log('🧹 Cleaning job description...');
    console.log('Original length:', text.length);
    console.log('Original text preview:', text.substring(0, 300) + '...');
    
    // Remove extra whitespace and normalize line breaks
    let cleanedText = text.replace(/\s+/g, ' ').trim();
    console.log('After whitespace normalization, length:', cleanedText.length);
    
    // For job descriptions from js_variables, just do basic cleaning
    // Don't apply aggressive filtering since these are already legitimate job descriptions
    if (cleanedText.toLowerCase().includes('job description') || 
        cleanedText.toLowerCase().includes('position overview') ||
        cleanedText.toLowerCase().includes('role description') ||
        cleanedText.toLowerCase().includes('job summary') ||
        cleanedText.toLowerCase().includes('position summary') ||
        cleanedText.length > 500) { // If it's a long text, it's likely a real job description
        
        console.log('Detected legitimate job description, applying minimal cleaning');
        
        // Only remove very specific unwanted patterns
        const unwantedPatterns = [
            /working at.*?breakroom.*?most people.*?powered by real frontline workers/gi,
            /small & medium businesses.*?enterprise businesses.*?partner with us/gi,
            /your privacy is our priority/gi
        ];
        
        for (const pattern of unwantedPatterns) {
            const beforeLength = cleanedText.length;
            cleanedText = cleanedText.replace(pattern, '');
            const afterLength = cleanedText.length;
            if (beforeLength !== afterLength) {
                console.log('Pattern removed content, length changed from', beforeLength, 'to', afterLength);
            }
        }
        
        console.log('Final cleaned length:', cleanedText.length);
        console.log('Final cleaned preview:', cleanedText.substring(0, 200) + '...');
        
        return cleanedText;
    }
    
    // For other content, apply more aggressive filtering
    console.log('Applying aggressive filtering for non-job description content');
    
    // Remove common unwanted sections
    const unwantedPatterns = [
        /working at.*?breakroom.*?most people.*?powered by real frontline workers/gi,
        /apply.*?save job.*?report/gi,
        /showing.*?results.*?page.*?jobs in/gi,
        /small & medium businesses.*?enterprise businesses.*?partner with us/gi,
        /your privacy is our priority/gi
    ];
    
    for (const pattern of unwantedPatterns) {
        const beforeLength = cleanedText.length;
        cleanedText = cleanedText.replace(pattern, '');
        const afterLength = cleanedText.length;
        if (beforeLength !== afterLength) {
            console.log('Pattern removed content, length changed from', beforeLength, 'to', afterLength);
        }
    }
    
    // Remove lines that are just job card content
    const lines = cleanedText.split('\n');
    const filteredLines = lines.filter(line => {
        const trimmedLine = line.trim();
        
        // Skip job card content
        if (trimmedLine.toLowerCase().includes('1-click apply') ||
            trimmedLine.toLowerCase().includes('full-time') ||
            trimmedLine.toLowerCase().includes('part-time') ||
            trimmedLine.toLowerCase().includes('on-site') ||
            trimmedLine.toLowerCase().includes('remote') ||
            trimmedLine.toLowerCase().includes('hybrid') ||
            trimmedLine.match(/\$\d+[K]?\/[a-z]+/i) ||
            trimmedLine.match(/\$\d+\.\d+[K]?\/[a-z]+/i) ||
            trimmedLine.match(/[A-Za-z\s]+, [A-Z]{2}\s*[•·]\s*[A-Za-z\-\s]+/i)) {
            return false;
        }
        
        return true;
    });
    
    cleanedText = filteredLines.join('\n').trim();
    
    // Remove leading/trailing whitespace
    cleanedText = cleanedText.replace(/^\s+|\s+$/g, '');
    
    console.log('Final cleaned length:', cleanedText.length);
    console.log('Final cleaned preview:', cleanedText.substring(0, 200) + '...');
    
    return cleanedText;
}

// Smart job description compression system
function compressJobDescription(jobDescription, originalLength) {
    console.log('🗜️ Compressing job description:', {
        originalLength: originalLength,
        targetLength: getTargetLength(originalLength)
    });
    
    // Get target length based on original length
    const targetLength = getTargetLength(originalLength);
    
    // If already under target, return as-is
    if (originalLength <= targetLength) {
        console.log('✅ Job description already within target length, no compression needed');
        return jobDescription;
    }
    
    // Apply compression strategies based on length
    let compressed = jobDescription;
    
    if (originalLength > 1500) {
        // Aggressive compression for anything over 1500 characters
        compressed = applyAggressiveCompression(compressed);
    } else {
        // Light compression for shorter descriptions
        compressed = applyLightCompression(compressed);
    }
    
    // Final truncation if still too long
    if (compressed.length > targetLength) {
        compressed = compressed.substring(0, targetLength - 100) + '...';
    }
    
    // Safety check: if still over 1000 characters, force truncate to 1000
    if (compressed.length > 1000) {
        console.log('⚠️ Safety truncation: forcing down to 1000 characters');
        compressed = compressed.substring(0, 1000) + '...';
    }
    
    // Additional check: if too short, don't return it
    if (compressed.length < 200) {
        console.log('⚠️ Compressed text is too short, likely incomplete extraction');
        return null;
    }
    
    console.log('🗜️ Compression complete:', {
        originalLength: originalLength,
        compressedLength: compressed.length,
        reduction: Math.round((1 - compressed.length / originalLength) * 100) + '%'
    });
    
    return compressed;
}

// Determine target length based on original length
function getTargetLength(originalLength) {
    // Target range: 600-1000 characters (optimal: 800)
    if (originalLength <= 600) return originalLength; // No compression needed
    if (originalLength <= 1000) return originalLength; // No compression needed
    if (originalLength <= 1500) return 800; // Light compression to optimal range
    if (originalLength > 1500) return 800; // Moderate compression to optimal range
    return 800; // Default to optimal range
}

// Light compression - remove obvious boilerplate
function applyLightCompression(text) {
    return text
        // Remove common ZipRecruiter boilerplate
        .replace(/Absolutely no calls please\./gi, '')
        .replace(/Please do not call the office\./gi, '')
        .replace(/No phone calls please\./gi, '')
        .replace(/Please apply online only\./gi, '')
        .replace(/Apply online at.*?\./gi, '')
        .replace(/Visit our website.*?\./gi, '')
        .replace(/For more information.*?\./gi, '')
        .replace(/ZipRecruiter, Inc\./gi, '')
        .replace(/Powered by ZipRecruiter/gi, '')
        .replace(/1-click apply/gi, '')
        .replace(/Apply now/gi, '')
        .replace(/Save job/gi, '')
        .replace(/Report job/gi, '')
        // Remove excessive whitespace
        .replace(/\s+/g, ' ')
        .trim();
}

// Moderate compression - remove sections and repetitive content
function applyModerateCompression(text) {
    let compressed = applyLightCompression(text);
    
    // Remove common repetitive sections
    const sectionsToRemove = [
        /equal opportunity employer.*?/gi,
        /diversity.*?inclusion.*?/gi,
        /we are an equal opportunity.*?/gi,
        /all qualified applicants.*?/gi,
        /we celebrate diversity.*?/gi,
        /we are committed to.*?diversity.*?/gi,
        /benefits include.*?$/gi,
        /compensation.*?$/gi,
        /salary.*?$/gi,
        /bonus.*?$/gi,
        /commission.*?$/gi,
        /health insurance.*?$/gi,
        /dental insurance.*?$/gi,
        /vision insurance.*?$/gi,
        /401k.*?$/gi,
        /paid time off.*?$/gi,
        /vacation.*?$/gi,
        /sick leave.*?$/gi,
        /holiday pay.*?$/gi,
        /flexible schedule.*?$/gi,
        /remote work.*?$/gi,
        /work from home.*?$/gi,
        /hybrid.*?$/gi
    ];
    
    sectionsToRemove.forEach(pattern => {
        compressed = compressed.replace(pattern, '');
    });
    
    // Remove repetitive bullet points
    compressed = removeRepetitiveBullets(compressed);
    
    return compressed.replace(/\s+/g, ' ').trim();
}

// Aggressive compression - keep only resume-relevant information
function applyAggressiveCompression(text) {
    console.log('🔍 Applying aggressive resume-focused filtering...');
    
               // Apply filters one at a time, checking length after each
           let compressed = text;
           
           // Filter 1: Remove EEO and diversity statements
           compressed = compressed
               .replace(/equal opportunity employer.*?/gi, '')
               .replace(/diversity.*?inclusion.*?/gi, '')
               .replace(/we are an equal opportunity.*?/gi, '')
               .replace(/all qualified applicants.*?/gi, '')
               .replace(/we celebrate diversity.*?/gi, '')
               .replace(/we are committed to.*?diversity.*?/gi, '')
               .replace(/we are proud to be.*?employer.*?/gi, '')
               .replace(/we do not discriminate.*?/gi, '')
               .replace(/we provide equal employment.*?/gi, '');
           
           if (compressed.length <= 1000) {
               console.log('✅ Stopped after EEO filter - length:', compressed.length);
           } else {
               // Filter 2: Remove benefits and compensation
               compressed = compressed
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
               
               if (compressed.length <= 1000) {
                   console.log('✅ Stopped after benefits filter - length:', compressed.length);
               } else {
                   // Filter 3: Remove application instructions
                   compressed = compressed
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
                   
                   if (compressed.length <= 1000) {
                       console.log('✅ Stopped after application filter - length:', compressed.length);
                   } else {
                       // Filter 4: Remove company culture and general statements
                       compressed = compressed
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
                       
                       if (compressed.length <= 1000) {
                           console.log('✅ Stopped after culture filter - length:', compressed.length);
                       } else {
                           // Filter 5: Remove scheduling and availability
                           compressed = compressed
                               .replace(/schedule.*?$/gi, '')
                               .replace(/shift.*?$/gi, '')
                               .replace(/hours.*?$/gi, '')
                               .replace(/availability.*?$/gi, '')
                               .replace(/full-time.*?$/gi, '')
                               .replace(/part-time.*?$/gi, '')
                               .replace(/temporary.*?$/gi, '')
                               .replace(/contract.*?$/gi, '')
                               .replace(/permanent.*?$/gi, '');
                           
                                      if (compressed.length <= 1000) {
               console.log('✅ Stopped after scheduling filter - length:', compressed.length);
           } else if (compressed.length < 600) {
               console.log('⚠️ Scheduling filter made it too short, reverting to previous step');
               // Revert to the state before scheduling filter
               compressed = text
                   .replace(/equal opportunity employer.*?/gi, '')
                   .replace(/diversity.*?inclusion.*?/gi, '')
                   .replace(/we are an equal opportunity.*?/gi, '')
                   .replace(/all qualified applicants.*?/gi, '')
                   .replace(/we celebrate diversity.*?/gi, '')
                   .replace(/we are committed to.*?diversity.*?/gi, '')
                   .replace(/we are proud to be.*?employer.*?/gi, '')
                   .replace(/we do not discriminate.*?/gi, '')
                   .replace(/we provide equal employment.*?/gi, '')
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
                   .replace(/work environment.*?$/gi, '')
                   .replace(/how to apply.*?$/gi, '')
                   .replace(/apply online.*?$/gi, '')
                   .replace(/apply now.*?$/gi, '')
                   .replace(/submit your application.*?$/gi, '')
                   .replace(/send your resume.*?$/gi, '')
                   .replace(/email your resume.*?$/gi, '')
                   .replace(/contact us.*?$/gi, '')
                   .replace(/call us.*?$/gi, '')
                   .replace(/visit our website.*?$/gi, '')
                   .replace(/for more information.*?$/gi, '')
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
               console.log('✅ Reverted to previous step - length:', compressed.length);
           } else {
                               // Filter 6: Remove ZipRecruiter boilerplate
                               compressed = compressed
                                   .replace(/absolutely no calls please.*?/gi, '')
                                   .replace(/please do not call.*?/gi, '')
                                   .replace(/no phone calls.*?/gi, '')
                                   .replace(/please apply online only.*?/gi, '')
                                   .replace(/ziprecruiter.*?/gi, '')
                                   .replace(/powered by.*?/gi, '')
                                   .replace(/1-click apply.*?/gi, '')
                                   .replace(/save job.*?/gi, '')
                                   .replace(/report job.*?/gi, '');
                               
                               if (compressed.length <= 1000) {
                                   console.log('✅ Stopped after boilerplate filter - length:', compressed.length);
                               } else {
                                   // Filter 7: Remove common filler words (only if still over 1000)
                                   compressed = compressed
                                       .replace(/\b(?:the|a|an|and|or|but|in|on|at|to|for|of|with|by|from|up|out|off|over|under|through|during|before|after|since|until|while|when|where|why|how|what|which|who|whom|whose|this|that|these|those|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|could|should|may|might|must|can|shall)\b/gi, ' ')
                                       .replace(/\b(?:you|your|we|our|us|they|them|their|he|she|it|his|her|its|me|my|mine|him|himself|herself|itself|myself|yourself|yourselves|ourselves|themselves)\b/gi, ' ')
                                       .replace(/\b(?:very|really|quite|rather|somewhat|fairly|pretty|extremely|highly|completely|totally|absolutely|definitely|certainly|surely|obviously|clearly|naturally|of course|indeed|actually|basically|essentially|fundamentally|primarily|mainly|mostly|largely|chiefly|principally|predominantly)\b/gi, ' ')
                                       .replace(/\b(?:good|great|excellent|outstanding|superior|exceptional|remarkable|notable|significant|important|essential|critical|crucial|vital|necessary|required|needed|wanted|desired|preferred|recommended|suggested|advised|encouraged|expected|anticipated|planned|scheduled|arranged|organized|coordinated)\b/gi, ' ')
                                       .replace(/\b(?:please|kindly|thank you|thanks|appreciate|grateful|welcome|invited|called|asked|requested|required|needed|wanted|looking for|seeking|searching|hiring|employing|recruiting|staffing|filling|opening|position|role|job|opportunity|career|profession|occupation|work|employment)\b/gi, ' ');
                                   
                                   console.log('✅ Applied all filters - length:', compressed.length);
                               }
                           }
                       }
                   }
               }
           }
    
    // Extract only resume-relevant sections
    const resumeRelevantSections = [];
    
    // Look for responsibilities/duties (most important for resume)
    const responsibilitiesMatch = compressed.match(/(?:responsibilities|duties|what you'll do|key responsibilities|primary duties|main duties|essential duties|core responsibilities)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
    if (responsibilitiesMatch && responsibilitiesMatch[1]) {
        const cleanResponsibilities = responsibilitiesMatch[1].trim();
        if (cleanResponsibilities.length > 20) {
            resumeRelevantSections.push('Responsibilities: ' + cleanResponsibilities);
        }
    }
    
    // Look for requirements/qualifications (very important for resume)
    const requirementsMatch = compressed.match(/(?:requirements|qualifications|what you need|skills|experience|knowledge|abilities|competencies|proficiencies)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
    if (requirementsMatch && requirementsMatch[1]) {
        const cleanRequirements = requirementsMatch[1].trim();
        if (cleanRequirements.length > 20) {
            resumeRelevantSections.push('Requirements: ' + cleanRequirements);
        }
    }
    
    // Look for education (important for resume)
    const educationMatch = compressed.match(/(?:education|degree|certification|diploma|bachelor|master|phd|high school|college|university)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
    if (educationMatch && educationMatch[1]) {
        const cleanEducation = educationMatch[1].trim();
        if (cleanEducation.length > 20) {
            resumeRelevantSections.push('Education: ' + cleanEducation);
        }
    }
    
    // Look for technical skills (very important for resume)
    const skillsMatch = compressed.match(/(?:technical skills|software|programming|languages|tools|technologies|systems|platforms|applications)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/is);
    if (skillsMatch && skillsMatch[1]) {
        const cleanSkills = skillsMatch[1].trim();
        if (cleanSkills.length > 20) {
            resumeRelevantSections.push('Technical Skills: ' + cleanSkills);
        }
    }
    
    // If we found structured sections, use them
    if (resumeRelevantSections.length > 0) {
        compressed = resumeRelevantSections.join('\n\n');
        console.log('✅ Extracted resume-relevant sections:', resumeRelevantSections.length);
    } else {
        // Fallback: take first 2-3 paragraphs that contain job-relevant keywords
        const paragraphs = compressed.split('\n\n').filter(p => {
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
            compressed = paragraphs.slice(0, 3).join('\n\n');
            console.log('✅ Extracted job-relevant paragraphs:', paragraphs.length);
        } else {
            // Last resort: take first 2 paragraphs
            const allParagraphs = compressed.split('\n\n').filter(p => p.trim().length > 50);
            compressed = allParagraphs.slice(0, 2).join('\n\n');
            console.log('⚠️ Using fallback: first 2 paragraphs');
        }
    }
    
    return compressed.replace(/\s+/g, ' ').trim();
}

// Extract key sections for aggressive compression
function extractKeySections(text) {
    const sections = [];
    
    // Look for job title/position
    const titleMatch = text.match(/^(.*?)(?:position|role|job|opportunity)/i);
    if (titleMatch) {
        sections.push(titleMatch[1].trim());
    }
    
    // Look for responsibilities/duties
    const responsibilitiesMatch = text.match(/(?:responsibilities|duties|what you'll do|key responsibilities).*?(?=\n\n|\n[A-Z]|$)/is);
    if (responsibilitiesMatch) {
        sections.push('Responsibilities: ' + responsibilitiesMatch[1].trim());
    }
    
    // Look for requirements/qualifications
    const requirementsMatch = text.match(/(?:requirements|qualifications|what you need|skills|experience).*?(?=\n\n|\n[A-Z]|$)/is);
    if (requirementsMatch) {
        sections.push('Requirements: ' + requirementsMatch[1].trim());
    }
    
    // Look for education
    const educationMatch = text.match(/(?:education|degree|certification).*?(?=\n\n|\n[A-Z]|$)/is);
    if (educationMatch) {
        sections.push('Education: ' + educationMatch[1].trim());
    }
    
    // If no structured sections found, take first 3 paragraphs
    if (sections.length === 0) {
        const paragraphs = text.split('\n\n').filter(p => p.trim().length > 50);
        sections.push(...paragraphs.slice(0, 3));
    }
    
    return sections;
}

// Remove repetitive bullet points
function removeRepetitiveBullets(text) {
    const lines = text.split('\n');
    const uniqueLines = [];
    const seenLines = new Set();
    
    for (const line of lines) {
        const cleanLine = line.trim().toLowerCase();
        if (cleanLine.length > 10 && !seenLines.has(cleanLine)) {
            seenLines.add(cleanLine);
            uniqueLines.push(line);
        }
    }
    
    return uniqueLines.join('\n');
}

// Remove repetitive content patterns
function removeRepetitiveContent(text) {
    // Remove duplicate sentences
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10);
    const uniqueSentences = [];
    const seenSentences = new Set();
    
    for (const sentence of sentences) {
        const cleanSentence = sentence.trim().toLowerCase();
        if (!seenSentences.has(cleanSentence)) {
            seenSentences.add(cleanSentence);
            uniqueSentences.push(sentence.trim());
        }
    }
    
    return uniqueSentences.join('. ') + '.';
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📨 Received message:', request);
    
    if (request.action === 'extractJobDescription') {
        // Handle async extraction
        (async () => {
            try {
                const result = await extractFromZipRecruiterWithRetry();
                console.log('✅ Extracted job data:', result ? 'Success' : 'Failed');
                
                if (result && result.jobDescription) {
                    sendResponse({ 
                        success: true, 
                        jobDescription: result.jobDescription,
                        jobTitle: result.jobTitle
                    });
                } else {
                    // Check if we're on a search results page using the same logic as the main function
                    const jobCards = document.querySelectorAll('[data-testid="jobCard"], .jobCard, .job-card, .search-result, .job-listing');
                    const isSearchResultsPage = jobCards.length > 5;
                    const isSearchPageByUrl = window.location.href.includes('/jobs-search') || 
                                             window.location.href.includes('?search=') || 
                                             window.location.href.includes('&page=');
                    const hasSearchResults = document.querySelectorAll('[data-testid="serp"], .serp, .search-results, .job-results').length > 0;
                    const isActuallySearchResults = isSearchResultsPage || (isSearchPageByUrl && hasSearchResults);
                    
                    if (isActuallySearchResults) {
                        sendResponse({ 
                            success: false, 
                            error: "No job description found. Please click on a specific job listing first to view its details, then try scraping again." 
                        });
                    } else {
                        sendResponse({ 
                            success: false, 
                            error: "No job description found on this page. Make sure you're on a job detail page with a visible job description." 
                        });
                    }
                }
            } catch (error) {
                console.error('❌ Error extracting job description:', error);
                sendResponse({ success: false, error: error.message });
            }
        })();
        
        return true; // Keep the message channel open for async response
    }
    
    return true; // Keep the message channel open for async response
});
  
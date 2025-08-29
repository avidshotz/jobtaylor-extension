// job-description-compressor.js - Job description compression and filtering logic

// Prioritize Responsibilities section and fill remaining space with other relevant content
function prioritizeResponsibilitiesSection(text, maxChars) {
    console.log('🎯 Prioritizing Responsibilities section...');
    console.log('🎯 Text preview:', text.substring(0, 300) + '...');
    
    // Look for Responsibilities section first
    const responsibilitiesPatterns = [
        /(?:responsibilities|duties|job duties|job responsibilities|key responsibilities|main duties|primary duties|essential functions|core responsibilities)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi,
        /(?:matrix provider|what to expect)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi
    ];
    
    let responsibilitiesSection = null;
    let responsibilitiesMatch = null;
    
    // Find the Responsibilities section
    for (const pattern of responsibilitiesPatterns) {
        const matches = text.match(pattern);
        if (matches && matches.length > 0) {
            responsibilitiesMatch = matches[0];
            responsibilitiesSection = matches[0].replace(/\s+/g, ' ').trim();
            console.log('✅ Found Responsibilities section:', responsibilitiesSection.length, 'characters');
            break;
        }
    }
    
    if (!responsibilitiesSection) {
        console.log('⚠️ No Responsibilities section found, trying alternative approach...');
        
        // Try to find any paragraph containing responsibilities-related keywords
        const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 50);
        
        for (const paragraph of paragraphs) {
            const cleanParagraph = paragraph.trim();
            if (cleanParagraph.toLowerCase().includes('responsibilities') ||
                cleanParagraph.toLowerCase().includes('duties') ||
                cleanParagraph.toLowerCase().includes('matrix provider') ||
                cleanParagraph.toLowerCase().includes('what to expect')) {
                
                responsibilitiesSection = cleanParagraph;
                console.log('✅ Found Responsibilities paragraph:', responsibilitiesSection.length, 'characters');
                break;
            }
        }
    }
    
    if (!responsibilitiesSection) {
        console.log('⚠️ Still no Responsibilities section found');
        return null;
    }
    
    // If Responsibilities section is already under maxChars, return it
    if (responsibilitiesSection.length <= maxChars) {
        console.log('✅ Responsibilities section fits within limit');
        return responsibilitiesSection;
    }
    
    // If Responsibilities section is too long, truncate it
    if (responsibilitiesSection.length > maxChars) {
        console.log('⚠️ Responsibilities section too long, truncating');
        return responsibilitiesSection.substring(0, maxChars - 100) + '...';
    }
    
    // If we have room for more content, add other relevant sections
    const remainingChars = maxChars - responsibilitiesSection.length;
    console.log('📏 Remaining space for additional content:', remainingChars, 'characters');
    
    if (remainingChars > 200) {
        // Look for other relevant sections to add
        const additionalSections = [];
        
        // Look for Qualifications/Requirements
        const qualificationsPattern = /(?:qualifications|requirements|must haves|essential qualifications)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi;
        const qualificationsMatch = text.match(qualificationsPattern);
        if (qualificationsMatch && qualificationsMatch[0]) {
            const qualifications = qualificationsMatch[0].replace(/\s+/g, ' ').trim();
            if (qualifications.length <= remainingChars - 100) {
                additionalSections.push(qualifications);
                console.log('✅ Added Qualifications section');
            }
        }
        
        // Look for About the Position
        const aboutPattern = /(?:about the position|position overview|job overview|role overview)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi;
        const aboutMatch = text.match(aboutPattern);
        if (aboutMatch && aboutMatch[0]) {
            const about = aboutMatch[0].replace(/\s+/g, ' ').trim();
            if (about.length <= remainingChars - 100) {
                additionalSections.push(about);
                console.log('✅ Added About the Position section');
            }
        }
        
        // Combine sections
        if (additionalSections.length > 0) {
            const combined = responsibilitiesSection + '\n\n' + additionalSections.join('\n\n');
            console.log('✅ Combined sections, total length:', combined.length);
            return combined;
        }
    }
    
    return responsibilitiesSection;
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
    
    if (originalLength > 1000) {
        // Try responsibilities-first approach for anything over 1000 characters
        console.log('🔍 Trying responsibilities-first approach...');
        const prioritizedText = prioritizeResponsibilitiesSection(compressed, 5000);
        if (prioritizedText && prioritizedText.length <= 5000) {
            console.log('✅ Successfully prioritized Responsibilities section');
            compressed = prioritizedText;
        } else {
            console.log('⚠️ Responsibilities prioritization failed, using regular compression');
            if (originalLength > 3000) {
                // Aggressive compression for anything over 3000 characters
                compressed = applyAggressiveCompression(compressed);
            } else {
                // Light compression for shorter descriptions
                compressed = applyLightCompression(compressed);
            }
        }
    } else {
        // Light compression for shorter descriptions
        compressed = applyLightCompression(compressed);
    }
    
    // Final truncation if still too long
    if (compressed.length > targetLength) {
        compressed = compressed.substring(0, targetLength - 100) + '...';
    }
    
            // Safety check: if still over 5000 characters, force truncate to 5000
        if (compressed.length > 5000) {
            console.log('⚠️ Safety truncation: forcing down to 5000 characters');
            compressed = compressed.substring(0, 5000) + '...';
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
    console.log('🎯 getTargetLength called with:', originalLength);
    
    // Target range: 1000-5000 characters (optimal: 3000)
    let target;
    if (originalLength <= 1000) {
        target = originalLength; // No compression needed
    } else if (originalLength <= 5000) {
        target = originalLength; // No compression needed
    } else if (originalLength <= 8000) {
        target = 3000; // Light compression to optimal range
    } else {
        target = 3000; // Moderate compression to optimal range
    }
    
    console.log('🎯 getTargetLength returning:', target);
    return target;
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

// Aggressive compression - keep only resume-relevant information
function applyAggressiveCompression(text) {
    console.log('🔍 Applying aggressive resume-focused filtering...');
    console.log('🔍 Input text length:', text.length);
    console.log('🔍 Input text preview:', text.substring(0, 300) + '...');
    
    // Array of filter functions to apply in order
    const filterFuncs = [
        filterEEOAndDiversity,
        filterBenefitsAndCompensation,
        filterApplicationInstructions,
        filterCompanyCulture,
        filterSchedulingAndAvailability,
        filterZipRecruiterBoilerplate
        // Removed filterFillerWords - too aggressive, makes text unreadable
    ];
    
    let compressed = text;
    const maxChars = 5000; // Updated to match new target
    const minChars = 1000;
    let i = 0;
    
    // While text is too long and we have more filters to try
    while (compressed.length > maxChars && i < filterFuncs.length) {
        compressed = filterDecider(filterFuncs[i], compressed, minChars, maxChars);
        i++;
    }
    
    // Extract only resume-relevant sections (if still needed and not already under 2500)
    if (compressed.length > 2500) {
        console.log('🔍 Extracting resume-relevant sections...');
        const sections = extractResumeRelevantSections(compressed);
        if (sections.length > 0) {
            compressed = sections.join(' ');
            console.log('✅ Extracted resume-relevant sections:', sections.length);
        }
    }
    
    return compressed.replace(/\s+/g, ' ').trim();
}

// Filter decider function - tests filter first, then decides whether to apply
function filterDecider(filterFunction, text, minChars, maxChars) {
    const filterName = filterFunction.name;
    
    // Test the filter to see what the result would be
    const testResult = filterFunction(text);
    
    console.log(`🔍 Testing ${filterName}:`, {
        currentLength: text.length,
        wouldResultIn: testResult.length,
        reduction: Math.round((1 - testResult.length / text.length) * 100) + '%'
    });
    
    // Only apply the filter if:
    // 1. Current text is above maxChars (too long)
    // 2. Test result is above minChars (not too short)
    // 3. Test result is between minChars and current length
    if (text.length > maxChars && 
        testResult.length >= minChars && 
        testResult.length < text.length) {
        
        text = testResult;
        console.log(`✅ Applied ${filterName} - length: ${text.length}`);
    } else if (testResult.length < minChars) {
        console.log(`⚠️ ${filterName} would make text too short (${testResult.length} chars), skipping`);
    } else {
        console.log(`⚠️ ${filterName} wouldn't help reach target length, skipping`);
    }
    
    return text;
}

// Filter 1: Remove EEO and diversity statements
function filterEEOAndDiversity(text) {
    return text
        .replace(/equal opportunity employer.*?\./gi, '')
        .replace(/diversity.*?inclusion.*?\./gi, '')
        .replace(/we are an equal opportunity.*?\./gi, '')
        .replace(/all qualified applicants.*?\./gi, '')
        .replace(/we celebrate diversity.*?\./gi, '')
        .replace(/we are committed to.*?diversity.*?\./gi, '')
        .replace(/we are proud to be.*?employer.*?\./gi, '')
        .replace(/we do not discriminate.*?\./gi, '')
        .replace(/we provide equal employment.*?\./gi, '')
        .replace(/it is the policy of.*?equal employment opportunities.*?\./gi, '')
        .replace(/it is also the policy of.*?qualified individuals.*?\./gi, '')
        .replace(/matrix is committed to.*?qualified individuals.*?\./gi, '')
        .replace(/consistent with the americans with disabilities act.*?\./gi, '')
        .replace(/reasonable accommodation.*?\./gi, '')
        .replace(/contact matrixhr.*?\./gi, '')
        .replace(/primary location.*?\./gi, '')
        .replace(/huntington beach.*?ca.*?\./gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Filter 2: Remove benefits and compensation
function filterBenefitsAndCompensation(text) {
    return text
        .replace(/benefits include.*?\./gi, '')
        .replace(/compensation.*?\./gi, '')
        .replace(/salary.*?\./gi, '')
        .replace(/bonus.*?\./gi, '')
        .replace(/commission.*?\./gi, '')
        .replace(/pay rate.*?\./gi, '')
        .replace(/hourly rate.*?\./gi, '')
        .replace(/annual salary.*?\./gi, '')
        .replace(/competitive pay.*?\./gi, '')
        .replace(/competitive salary.*?\./gi, '')
        .replace(/health insurance.*?\./gi, '')
        .replace(/dental insurance.*?\./gi, '')
        .replace(/vision insurance.*?\./gi, '')
        .replace(/401k.*?\./gi, '')
        .replace(/retirement plan.*?\./gi, '')
        .replace(/paid time off.*?\./gi, '')
        .replace(/vacation.*?\./gi, '')
        .replace(/sick leave.*?\./gi, '')
        .replace(/holiday pay.*?\./gi, '')
        .replace(/flexible schedule.*?\./gi, '')
        .replace(/remote work.*?\./gi, '')
        .replace(/work from home.*?\./gi, '')
        .replace(/hybrid.*?\./gi, '')
        .replace(/on-site.*?\./gi, '')
        .replace(/work location.*?\./gi, '')
        .replace(/work environment.*?\./gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Filter 3: Remove application instructions
function filterApplicationInstructions(text) {
    return text
        .replace(/how to apply.*?\./gi, '')
        .replace(/apply online.*?\./gi, '')
        .replace(/apply now.*?\./gi, '')
        .replace(/submit your application.*?\./gi, '')
        .replace(/send your resume.*?\./gi, '')
        .replace(/email your resume.*?\./gi, '')
        .replace(/contact us.*?\./gi, '')
        .replace(/call us.*?\./gi, '')
        .replace(/visit our website.*?\./gi, '')
        .replace(/for more information.*?\./gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Filter 4: Remove company culture and general statements
function filterCompanyCulture(text) {
    return text
        .replace(/we are looking for.*?team player.*?\./gi, '')
        .replace(/join our team.*?\./gi, '')
        .replace(/be part of.*?\./gi, '')
        .replace(/we offer.*?\./gi, '')
        .replace(/we provide.*?\./gi, '')
        .replace(/we are committed to.*?\./gi, '')
        .replace(/we value.*?\./gi, '')
        .replace(/we believe in.*?\./gi, '')
        .replace(/our company.*?\./gi, '')
        .replace(/our team.*?\./gi, '')
        .replace(/our organization.*?\./gi, '')
        .replace(/our mission.*?\./gi, '')
        .replace(/our vision.*?\./gi, '')
        .replace(/our values.*?\./gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Filter 5: Remove scheduling and availability
function filterSchedulingAndAvailability(text) {
    return text
        .replace(/schedule.*?\./gi, '')
        .replace(/shift.*?\./gi, '')
        .replace(/hours.*?\./gi, '')
        .replace(/availability.*?\./gi, '')
        .replace(/full-time.*?\./gi, '')
        .replace(/part-time.*?\./gi, '')
        .replace(/temporary.*?\./gi, '')
        .replace(/contract.*?\./gi, '')
        .replace(/permanent.*?\./gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Filter 6: Remove ZipRecruiter boilerplate
function filterZipRecruiterBoilerplate(text) {
    return text
        .replace(/absolutely no calls please.*?\./gi, '')
        .replace(/please do not call.*?\./gi, '')
        .replace(/no phone calls.*?\./gi, '')
        .replace(/please apply online only.*?\./gi, '')
        .replace(/ziprecruiter.*?\./gi, '')
        .replace(/powered by.*?\./gi, '')
        .replace(/1-click apply.*?\./gi, '')
        .replace(/save job.*?\./gi, '')
        .replace(/report job.*?\./gi, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Filter 7: Remove common filler words (only if still over 1000)
function filterFillerWords(text) {
    return text
        .replace(/\b(?:the|a|an|and|or|but|in|on|at|to|for|of|with|by|from|up|out|off|over|under|through|during|before|after|since|until|while|when|where|why|how|what|which|who|whom|whose|this|that|these|those|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|could|should|may|might|must|can|shall)\b/gi, ' ')
        .replace(/\b(?:please|kindly|thank you|thanks|appreciate|grateful|welcome|invited|called|asked|requested|required|needed|wanted|looking for|seeking|searching|hiring|employing|recruiting|staffing|filling|opening|position|role|job|opportunity|career|profession|occupation|work|employment)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}



// Extract resume-relevant sections from job description
function extractResumeRelevantSections(text) {
    const sections = [];
    
    // Look for key sections that are relevant for resume building
    const sectionPatterns = [
        /(?:responsibilities|duties|requirements|qualifications|skills|experience|education|training|certifications?|licenses?)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi,
        /(?:technical skills|soft skills|hard skills|computer skills|software|programs?|systems?|tools?|equipment|machinery)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi,
        /(?:job duties|job responsibilities|key responsibilities|main duties|primary duties|essential functions|core responsibilities)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi,
        /(?:about the position|position overview|job overview|role overview)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi,
        /(?:must haves|requirements|qualifications|essential qualifications)[:\s]*([^]*?)(?=\n\n|\n[A-Z][A-Z\s]*:|$)/gi
    ];
    
    sectionPatterns.forEach(pattern => {
        const matches = text.match(pattern);
        if (matches) {
            matches.forEach(match => {
                const cleanMatch = match.replace(/\s+/g, ' ').trim();
                if (cleanMatch.length > 20) {
                    sections.push(cleanMatch);
                }
            });
        }
    });
    
    // If no specific sections found, extract first few paragraphs
    if (sections.length === 0) {
        const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 50);
        sections.push(...paragraphs.slice(0, 4)); // Take first 4 substantial paragraphs
    }
    
    return sections;
}

// Clean job description - remove HTML tags and normalize whitespace
function cleanJobDescription(text) {
    if (!text) return null;
    
    // Remove HTML tags
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = text;
    const cleanText = tempDiv.textContent || tempDiv.innerText || '';
    
    // Normalize whitespace
    return cleanText
        .replace(/\s+/g, ' ')
        .replace(/\n\s*\n/g, '\n')
        .trim();
}

// Export functions for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        compressJobDescription,
        getTargetLength,
        applyLightCompression,
        applyAggressiveCompression,
        extractResumeRelevantSections,
        cleanJobDescription,
        prioritizeResponsibilitiesSection
    };
}

// Make functions available globally for Chrome extension
if (typeof window !== 'undefined') {
    window.compressJobDescription = compressJobDescription;
    window.getTargetLength = getTargetLength;
    window.applyLightCompression = applyLightCompression;
    window.applyAggressiveCompression = applyAggressiveCompression;
    window.extractResumeRelevantSections = extractResumeRelevantSections;
    window.cleanJobDescription = cleanJobDescription;
    window.prioritizeResponsibilitiesSection = prioritizeResponsibilitiesSection;
}

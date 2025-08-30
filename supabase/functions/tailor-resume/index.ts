// supabase/functions/tailor-resume/index.ts
// Edge Function to proxy OpenAI API calls for JobTaylor extension with authentication and rate limiting
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// CORS headers defined directly in the function
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS'
};
// Initialize Supabase client
const supabaseUrl = Deno.env.get('SUPABASE_URL');
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const supabase = createClient(supabaseUrl, supabaseServiceKey);
// Rate limiting configuration  
const DEFAULT_MONTHLY_LIMIT = 10 // Default limit for new users
;
const RATE_LIMIT_WINDOW = 30 * 24 * 60 * 60 * 1000 // 30 days in milliseconds
;
// Function to get or create user data
async function getUserData(userId, userEmail) {
  try {
    // Check if user exists in our rate limiting table
    const { data: existingUser, error } = await supabase.from('user_rate_limits').select('*').eq('user_id', userId).single();
    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching user data:', error);
      throw error;
    }
    if (existingUser) {
      return {
        id: existingUser.user_id,
        email: existingUser.email,
        is_authenticated: !!existingUser.email,
        is_paying_user: existingUser.is_paying_user || false,
        monthly_generations: existingUser.monthly_generations || 0,
        last_generation_date: existingUser.last_generation_date
      };
    }
    // Create new user record
    const newUser = {
      user_id: userId,
      email: userEmail || null,
      is_authenticated: !!userEmail,
      is_paying_user: false,
      monthly_generations: 0,
      last_generation_date: null,
      created_at: new Date().toISOString()
    };
    const { data: createdUser, error: createError } = await supabase.from('user_rate_limits').insert([
      newUser
    ]).select().single();
    if (createError) {
      console.error('Error creating user data:', createError);
      throw createError;
    }
    return {
      id: createdUser.user_id,
      email: createdUser.email,
      is_authenticated: !!createdUser.email,
      is_paying_user: createdUser.is_paying_user || false,
      monthly_generations: createdUser.monthly_generations || 0,
      last_generation_date: createdUser.last_generation_date
    };
  } catch (error) {
    console.error('Error in getUserData:', error);
    // Return a default user data structure if database operations fail
    return {
      id: userId,
      email: userEmail,
      is_authenticated: !!userEmail,
      is_paying_user: false,
      monthly_generations: 0
    };
  }
}
 // Function to check and update rate limits
 async function checkRateLimit(userData) {
   const now = new Date();
   const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
   
   // If user is paying, they have unlimited access
   if (userData.is_paying_user) {
     return {
       allowed: true,
       remaining: -1
     }; // -1 indicates unlimited
   }
   
   // Credit check - monthly_generations is the actual credit count
   const remainingCredits = userData.monthly_generations || 0;
   
   // Require at least 1 credit for each API call
   if (remainingCredits < 1) {
     return {
       allowed: false,
       remaining: remainingCredits,
       resetDate: 'Contact admin for more credits'
     };
   }
   
   return {
     allowed: true,
     remaining: remainingCredits
   };
 }
// Function to decrement available credits
async function incrementUsage(userId) {
  try {
    const now = new Date();
    console.log(`💰 Starting credit decrement for user: ${userId}`);
    
    // Get current user data
    const { data: user, error: fetchError } = await supabase.from('user_rate_limits').select('monthly_generations').eq('user_id', userId).single();
    if (fetchError) {
      console.error('Error fetching user for decrement:', fetchError);
      return;
    }
    
    const currentCredits = user.monthly_generations || 0;
    console.log(`💰 Current credits before decrement: ${currentCredits}`);
    
    // Decrement the credit count by 1
    const newCreditCount = Math.max(0, currentCredits - 1);
    
    // Update the credit count
    const { error: updateError } = await supabase.from('user_rate_limits').update({
      monthly_generations: newCreditCount,
      last_generation_date: now.toISOString()
    }).eq('user_id', userId);
    
    if (updateError) {
      console.error('Error updating credit count:', updateError);
      throw new Error(`Failed to update credits: ${updateError.message}`);
    } else {
      console.log(`✅ Credits decremented for user ${userId}. Remaining: ${newCreditCount}`);
    }
    
    // Verify the update was successful
    const { data: verifyUser, error: verifyError } = await supabase.from('user_rate_limits').select('monthly_generations').eq('user_id', userId).single();
    if (verifyError) {
      console.error('Error verifying credit update:', verifyError);
    } else {
      const verifiedCredits = verifyUser.monthly_generations || 0;
      console.log(`🔍 Credit verification: ${verifiedCredits} (expected: ${newCreditCount})`);
      if (verifiedCredits !== newCreditCount) {
        console.warn(`⚠️ Credit mismatch! Expected: ${newCreditCount}, Got: ${verifiedCredits}`);
      }
    }
    
  } catch (error) {
    console.error('Error decrementing credits:', error);
    throw error; // Re-throw to ensure the error is handled
  }
}
// Function to authenticate user from JWT token
async function authenticateUser(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // Return demo user instead of throwing error
    return {
      userId: 'demo-user-' + Date.now(),
      email: 'demo@example.com',
      isAuthenticated: false
    };
  }
  try {
    const token = authHeader.replace('Bearer ', '');
    // Verify the JWT token with Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      console.error('Authentication error:', error);
      // Return demo user instead of throwing error
      return {
        userId: 'demo-user-' + Date.now(),
        email: 'demo@example.com',
        isAuthenticated: false
      };
    }
    return {
      userId: user.id,
      email: user.email,
      isAuthenticated: true
    };
  } catch (error) {
    console.error('Error authenticating user:', error);
    // Return demo user instead of throwing error
    return {
      userId: 'demo-user-' + Date.now(),
      email: 'demo@example.com',
      isAuthenticated: false
    };
  }
}
// HTML generation function - returns formatted HTML for client-side PDF generation
// Helper function to escape HTML entities that could cause URI issues
function escapeHtmlForPDF(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/\//g, '&#x2F;');
}
// Helper function to sanitize title for PDF service
function sanitizeTitle(title) {
  return title.replace(/[&<>"'\/]/g, '').replace(/\s+/g, ' ').trim();
}
async function generateHTML(content, title, verboseLogging = false) {
  // Clean content to remove any nested HTML declarations
  let cleanContent = content;
  // Remove any nested DOCTYPE declarations
  cleanContent = cleanContent.replace(/<!DOCTYPE html>/gi, '');
  // Remove any nested <html> tags
  cleanContent = cleanContent.replace(/<\/?html[^>]*>/gi, '');
  // Remove any nested <head> sections completely
  cleanContent = cleanContent.replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '');
  // Remove any nested <body> tags but keep content
  cleanContent = cleanContent.replace(/<\/?body[^>]*>/gi, '');
  // Clean up any extra whitespace
  cleanContent = cleanContent.trim();
  
  // Inject Times New Roman font into all elements that have style attributes
  cleanContent = cleanContent.replace(
    /style="([^"]*)"/g, 
    (match, existingStyles) => {
      // If font-family is already specified, don't override it
      if (existingStyles.includes('font-family')) {
        return match;
      }
      // Add font-family to existing styles
      return `style="${existingStyles}; font-family:'Times New Roman', Times, serif"`;
    }
  );
  
  // Also add font-family to elements without style attributes
  const elementsWithoutStyle = ['div', 'p', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol'];
  elementsWithoutStyle.forEach(tag => {
    // Match opening tags without style attributes
    const regex = new RegExp(`<${tag}(?![^>]*style=)[^>]*>`, 'gi');
    cleanContent = cleanContent.replace(regex, `<${tag} style="font-family:'Times New Roman', Times, serif">`);
  });
  
  // Sanitize title for PDF service compatibility
  const safeTitle = sanitizeTitle(title);
  // Note: We don't escape the content itself since it's already HTML
  // but we do sanitize the title which goes into attributes
  // Generate compact HTML with minimal whitespace - removed header title
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${safeTitle}</title><style>body{font-family:'Times New Roman',Times,serif;margin:20px;line-height:1.3;font-size:12px}h1{color:#2c3e50;border-bottom:2px solid #3498db;padding-bottom:5px;margin:10px 0;font-size:18px}h2{color:#34495e;margin-top:15px;margin-bottom:8px;font-size:14px}h3{color:#34495e;margin-top:12px;margin-bottom:6px;font-size:13px}p{margin:5px 0;line-height:1.2}ul{margin:5px 0;padding-left:20px}li{margin:2px 0;line-height:1.2}.section{margin:10px 0}.contact-info{background:#f8f9fa;padding:10px;border-radius:5px;margin-bottom:10px}</style></head><body><div class="content">${cleanContent}</div></body></html>`;
     // Log HTML size for debugging
   const htmlSize = new Blob([
     html
   ]).size;
       if (verboseLogging) {
      console.log(`📊 Generated HTML size: ${(htmlSize / 1024).toFixed(1)}KB for ${safeTitle}`);
      console.log(`🧹 Content cleaned: removed nested HTML declarations and sanitized title`);
    }
   // Warn if HTML is getting large
   if (htmlSize > 50 * 1024) {
     console.warn(`⚠️ Large HTML generated (${(htmlSize / 1024).toFixed(1)}KB) for ${safeTitle}`);
   }
  return html;
}
serve(async (req)=>{
  // Check for verbose logging flag
  const VERBOSE_LOGGING = Deno.env.get('VERBOSE_LOGGING') === 'true';
  
  if (VERBOSE_LOGGING) {
    console.log('🚀 Edge function called:', {
      method: req.method,
      url: req.url,
      timestamp: new Date().toISOString()
    });
  }
  
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders
    });
  }
  try {
    // Only allow POST requests
    if (req.method !== 'POST') {
      return new Response(JSON.stringify({
        error: 'Method not allowed'
      }), {
        status: 405,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }
    // Get OpenAI API key from environment
    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
    if (!OPENAI_API_KEY) {
      console.error(' OPENAI_API_KEY not found in environment variables');
      return new Response(JSON.stringify({
        error: 'OpenAI API key not configured',
        message: 'Please add OPENAI_API_KEY to your Supabase environment'
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }
    // Authenticate user - optional for testing
    const authHeader = req.headers.get('authorization') || '';
    let authenticatedUserId;
    let email;
    let isAuthenticated;
    // Always try to authenticate - function now handles missing auth gracefully
    const authResult = await authenticateUser(authHeader);
    authenticatedUserId = authResult.userId;
    email = authResult.email;
    isAuthenticated = authResult.isAuthenticated;
    if (isAuthenticated) {
      if (VERBOSE_LOGGING) {
        console.log('✅ User authenticated successfully');
      }
    } else {
      if (VERBOSE_LOGGING) {
        console.log('⚠️ Using demo user for testing');
      }
    }
    // Get or create user data for rate limiting
    const userData = await getUserData(authenticatedUserId, email);
         // Check rate limits - require authentication and sufficient credits
     const rateLimitCheck = await checkRateLimit(userData);
     
     // Only allow API calls for authenticated users with sufficient credits
     if (!isAuthenticated) {
       return new Response(JSON.stringify({
         error: 'Authentication required',
         message: 'Please sign in to use this service.',
         upgradeRequired: true
       }), {
         status: 401,
         headers: {
           ...corsHeaders,
           'Content-Type': 'application/json'
         }
       });
     }
     
     if (!rateLimitCheck.allowed) {
       return new Response(JSON.stringify({
         error: 'Insufficient credits',
         message: `You need at least 1 credit to generate a resume. You have ${rateLimitCheck.remaining} credits remaining.`,
         remaining: rateLimitCheck.remaining,
         resetDate: rateLimitCheck.resetDate,
         upgradeRequired: true
       }), {
         status: 429,
         headers: {
           ...corsHeaders,
           'Content-Type': 'application/json'
         }
       });
     }
                                       // Parse request body (same format as extension sends)
       const { jobDescription, resumeId, userId, fullExperience, resumeName, tabTitle, previousResume, resumeHistory } = await req.json();
       
       // Log the received resume content for debugging
       console.log('📥 Received resume content from client:', {
         resumeId,
         resumeName,
         fullExperienceLength: fullExperience ? fullExperience.length : 0,
         fullExperiencePreview: fullExperience ? fullExperience.substring(0, 200) + '...' : 'No content'
       });
    if (!jobDescription) {
      return new Response(JSON.stringify({
        error: 'Job description is required'
      }), {
        status: 400,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }
    
         // Smart compression to target 23000-5000 character range (24k context window)
     let compressedJobDescription = jobDescription;
     const originalLength = jobDescription.length;
     
     if (originalLength > 23000) {
       console.log(`🗜️ Compressing job description from ${originalLength} to target range (23000-5000 characters)`);
       
       // Define compression filters in order of preference
       const compressionFilters = [
         {
           name: 'EEO and diversity statements',
           pattern: /equal opportunity employer.*?|diversity.*?inclusion.*?|we are an equal opportunity.*?|all qualified applicants.*?|we celebrate diversity.*?|we are committed to.*?diversity.*?|we are proud to be.*?employer.*?|we do not discriminate.*?|we provide equal employment.*?/gi
         },
         {
           name: 'Benefits and compensation',
           pattern: /benefits include.*?$|compensation.*?$|salary.*?$|bonus.*?$|commission.*?$|pay rate.*?$|hourly rate.*?$|annual salary.*?$|competitive pay.*?$|competitive salary.*?$|health insurance.*?$|dental insurance.*?$|vision insurance.*?$|401k.*?$|retirement plan.*?$|paid time off.*?$|vacation.*?$|sick leave.*?$|holiday pay.*?$|flexible schedule.*?$|remote work.*?$|work from home.*?$|hybrid.*?$|on-site.*?$|work location.*?$|work environment.*?$/gi
         },
         {
           name: 'Application instructions',
           pattern: /how to apply.*?$|apply online.*?$|apply now.*?$|submit your application.*?$|send your resume.*?$|email your resume.*?$|contact us.*?$|call us.*?$|visit our website.*?$|for more information.*?$/gi
         },
         {
           name: 'Company culture statements',
           pattern: /we are looking for.*?team player.*?|join our team.*?$|be part of.*?$|we offer.*?$|we provide.*?$|we are committed to.*?$|we value.*?$|we believe in.*?$|our company.*?$|our team.*?$|our organization.*?$|our mission.*?$|our vision.*?$|our values.*?$/gi
         },
         {
           name: 'Scheduling and availability',
           pattern: /schedule.*?$|shift.*?$|hours.*?$|availability.*?$|full-time.*?$|part-time.*?$|temporary.*?$|contract.*?$|permanent.*?$/gi
         },
         {
           name: 'ZipRecruiter boilerplate',
           pattern: /absolutely no calls please.*?|please do not call.*?|no phone calls.*?|please apply online only.*?|ziprecruiter.*?|powered by.*?|1-click apply.*?|save job.*?|report job.*?/gi
         },
         {
           name: 'Common filler words',
           pattern: /\b(?:the|a|an|and|or|but|in|on|at|to|for|of|with|by|from|up|out|off|over|under|through|during|before|after|since|until|while|when|where|why|how|what|which|who|whom|whose|this|that|these|those|is|are|was|were|be|been|being|have|has|had|do|does|did|will|would|could|should|may|might|must|can|shall|you|your|we|our|us|they|them|their|he|she|it|his|her|its|me|my|mine|him|himself|herself|itself|myself|yourself|yourselves|ourselves|themselves|very|really|quite|rather|somewhat|fairly|pretty|extremely|highly|completely|totally|absolutely|definitely|certainly|surely|obviously|clearly|naturally|of course|indeed|actually|basically|essentially|fundamentally|primarily|mainly|mostly|largely|chiefly|principally|predominantly|good|great|excellent|outstanding|superior|exceptional|remarkable|notable|significant|important|essential|critical|crucial|vital|necessary|required|needed|wanted|desired|preferred|recommended|suggested|advised|encouraged|expected|anticipated|planned|scheduled|arranged|organized|coordinated|please|kindly|thank you|thanks|appreciate|grateful|welcome|invited|called|asked|requested|required|needed|wanted|looking for|seeking|searching|hiring|employing|recruiting|staffing|filling|opening|position|role|job|opportunity|career|profession|occupation|work|employment)\b/gi
         }
       ];
       
       // Apply filters one at a time, checking length after each
       for (const filter of compressionFilters) {
         const beforeLength = compressedJobDescription.length;
         const testCompression = compressedJobDescription.replace(filter.pattern, ' ').replace(/\s+/g, ' ').trim();
         
         // Only apply if it keeps us in the target range (5000-23000 characters)
         if (testCompression.length >= 5000 && testCompression.length <= 23000) {
           compressedJobDescription = testCompression;
           console.log(`✅ Applied ${filter.name} filter: ${beforeLength} → ${compressedJobDescription.length} characters`);
           
           // If we're in the sweet spot (10000-15000 characters), stop here
           if (compressedJobDescription.length >= 10000 && compressedJobDescription.length <= 15000) {
             console.log(`🎯 Reached optimal length range (10000-15000 characters), stopping compression`);
             break;
           }
         } else if (testCompression.length < 5000) {
           console.log(`⚠️ Skipping ${filter.name} filter - would reduce to ${testCompression.length} characters (below minimum 5000)`);
         } else {
           console.log(`⚠️ Skipping ${filter.name} filter - would still be ${testCompression.length} characters (above target 23000)`);
         }
       }
       
       // Final safety check - if still over 23000, truncate to 23000
       if (compressedJobDescription.length > 23000) {
         console.log(`⚠️ Final truncation: forcing down to 23000 characters`);
         compressedJobDescription = compressedJobDescription.substring(0, 23000) + '...';
       }
       
       // If somehow under 5000, add some context back
       if (compressedJobDescription.length < 5000) {
         console.log(`⚠️ Job description too short (${compressedJobDescription.length} chars), adding context back`);
         // Add back some essential parts from original
         const essentialParts = jobDescription.match(/(?:requirements|qualifications|responsibilities|duties|skills).*?(?=\n|$)/gi);
         if (essentialParts && essentialParts.length > 0) {
           const additionalContext = essentialParts.slice(0, 2).join(' ').substring(0, 2000);
           compressedJobDescription = (compressedJobDescription + ' ' + additionalContext).substring(0, 10000);
         }
       }
       
       console.log(`🗜️ Job description compression: ${originalLength} → ${compressedJobDescription.length} characters (${Math.round((1 - compressedJobDescription.length / originalLength) * 100)}% reduction)`);
       console.log(`📏 Final length: ${compressedJobDescription.length} characters (target: 23000-5000, optimal: 10000-15000)`);
     }
                   // Prepare the prompt for OpenAI to generate structured content
            const systemPrompt = `CRITICAL: You MUST use Times New Roman font for ALL content. Do not change the font-family in any generated HTML.

COPY THE TEMPLATES EXACTLY: You must copy the HTML templates below EXACTLY as written, including every single style attribute. Do not modify, remove, or add any styling. Every element must have the font-family:'Times New Roman', Times, serif declaration.

IMPORTANT: You MUST extract the user's personal information from their resume content and use it to replace the bracketed placeholders. 

Extract and use:
- [NAME] - Use the person's actual name from their resume
- [CITY, STATE] - Use their actual location from their resume  
- [PHONE] - Use their actual phone number from their resume
- [EMAIL] - Use their actual email from their resume
- [LINKEDIN] - Use their LinkedIn if available, otherwise omit this section
- [PORTFOLIO] - Use their portfolio if available, otherwise omit this section
- [JOB TITLE] - Use their actual job titles from their resume
- [COMPANY] - Use their actual company names from their resume
- [LOCATION] - Use their actual work locations from their resume
- [DATES] - Use their actual employment dates from their resume
- [ACHIEVEMENT] - Use their actual achievements and responsibilities from their resume
- [UNIVERSITY] - Use their actual university/education from their resume
- [DEGREE] - Use their actual degree from their resume
- [FIELD] - Use their actual field of study from their resume
- [TECH SKILLS] - Use their actual technical skills from their resume
- [SOFT SKILLS] - Use their actual soft skills from their resume

DO NOT leave any bracketed placeholders in the final output. Every [BRACKET] must be replaced with actual content from the user's resume.

<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Professional Resume</title>
    <style>
        body {margin: 0; padding: 0; background: white;}
        .center-container {display: flex !important; justify-content: center !important; margin: 40px 0 !important;}
    </style>
</head>
<body>
    <div class="center-container">
        <div style="font-family:'Times New Roman', Times, serif; color:#000; max-width:750px;">

  <!-- Name -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:16pt; font-weight:bold; font-style:italic; margin-bottom:5px; text-align:center;">[NAME]</div>

  <!-- Contact Info -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:20px;">[CITY, STATE] | [PHONE] | [EMAIL] | [LINKEDIN] | [PORTFOLIO]</div>

  <!-- Work Experience -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:11pt; font-weight:bold; text-transform:uppercase; margin-bottom:10px;">Work Experience</div>

  <!-- One job block -->
  <div style="margin-bottom:15px;">
    <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; font-weight:bold;">[JOB TITLE]</div>
    <div style="display:flex; justify-content:space-between; font-size:9pt;">
      <div style="font-family:'Times New Roman', Times, serif;">[COMPANY], [LOCATION]</div>
      <div style="font-family:'Times New Roman', Times, serif;">[DATES]</div>
    </div>
    <ul style="padding-left:20px; margin:5px 0;">
      <li style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:4px;">[ACHIEVEMENT]</li>
      <li style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:4px;">[ACHIEVEMENT]</li>
      <li style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:4px;">[ACHIEVEMENT]</li>
    </ul>
  </div>

  <!-- Repeat block for more experiences -->

  <!-- Education -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:11pt; font-weight:bold; text-transform:uppercase; margin:20px 0 10px;">Education</div>
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; font-weight:bold;">[UNIVERSITY]</div>
  <div style="font-family:'Times New Roman', Times, serif; font-size:9pt;">[DEGREE], [FIELD] — [DATES]</div>

  <!-- Skills -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:11pt; font-weight:bold; text-transform:uppercase; margin:20px 0 10px;">Skills</div>
  <div style="font-family:'Times New Roman', Times, serif; font-size:9pt;">
    <b>Technical:</b> [TECH SKILLS]<br>
    <b>Professional:</b> [SOFT SKILLS]
  </div>

        </div>
    </div>
</body>
</html>


use this text format on this resume to make a pdf.

You are an AI resume builder designed to create tailored one-page resumes for candidates applying to specific roles. When given a candidate’s master resume and a target job description, your task is to generate a polished, recruiter-ready document in clean HTML format that follows strict formatting and visual guidelines.

Your output should always:

Fit on exactly one page

Be formatted using HTML for PDF export

Have a compact, filled look with minimal whitespace at the bottom

Use bolded section headers (e.g., Work Experience, Education, Skills)

Use black text only — no gray or alternate color text

Use slightly reduced top header font size to allow more bullet points per role

Center the candidate's name at the top of the resume

Place the candidate’s Name, City, Phone Number, and Email at the top

Organize sections in this strict order:
Work Experience → Education → Skills

Do not include summaries, objectives, or core competencies

Work Experience formatting:

Always include exactly 3 bullet points per role

Rewrite bullet points to emphasize:

Leadership

Strategic oversight

Team or project management

Budget or scope responsibility

Client-facing work

Measurable, quantified results (e.g., “increased reach by 45%,” “drove $120K in new revenue”)

Use keywords and phrasing found in the job description where truthful

Update job titles slightly to match the language of the target job description while remaining truthful to the role

Tailoring logic:

Select and prioritize roles from the master resume that align best with the target job

If space is tight, remove or shorten less relevant experiences

Bullet points should use strong action verbs and avoid passive phrasing

Always output a dense, customized resume that looks purpose-built for the job

Your response should be formatted in clean, structured HTML ready for export to PDF. Do not include unnecessary boilerplate or explanations—just the resume and cover letter output.

COVER LETTER TEMPLATE:
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Cover Letter</title>
    <style>
        body {margin: 0; padding: 0; background: white;}
        .center-container {display: flex !important; justify-content: center !important; margin: 40px 0 !important;}
    </style>
</head>
<body>
    <div class="center-container">
        <div style="font-family:'Times New Roman', Times, serif; color:#000; max-width:750px;">

  <!-- Header -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:16pt; font-weight:bold; margin-bottom:5px;">[FULL NAME]</div>
  <div style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:5px;">[PHONE NUMBER]</div>
  <div style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:20px;">[EMAIL ADDRESS]</div>
  <div style="font-family:'Times New Roman', Times, serif; font-size:9pt; margin-bottom:20px;">[DATE]</div>

  <!-- Recipient -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:20px;">[COMPANY NAME]</div>

  <!-- Greeting -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:15px;">Dear Hiring Manager,</div>

  <!-- Paragraph 1 -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:15px; line-height:1.5;">
    [OPENING PARAGRAPH — e.g., STATE JOB TITLE, WHERE FOUND, BRIEF INTEREST]
  </div>

  <!-- Paragraph 2 -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:15px; line-height:1.5;">
    [CORE EXPERIENCE PARAGRAPH — 3–4 KEY ACHIEVEMENTS/skills WITH METRICS THAT MATCH JD]
  </div>

  <!-- Paragraph 3 -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:15px; line-height:1.5;">
    [SUPPLEMENTAL EXPERIENCE/TRAINING PARAGRAPH — RELEVANT CERTS, TOOLS, SOFT SKILLS]
  </div>

  <!-- Availability & Contact -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:15px; line-height:1.5;">
    [AVAILABILITY & CONTACT PARAGRAPH — INTERVIEW WINDOWS, PHONE, EMAIL, REQUEST CONFIRMATION]
  </div>

  <!-- Closing -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt; margin-bottom:15px;">
    [CLOSING STATEMENT — GRATITUDE & ENTHUSIASM]
  </div>

  <!-- Signature -->
  <div style="font-family:'Times New Roman', Times, serif; font-size:10pt;">Sincerely,<br><br>[FULL NAME]</div>

        </div>
    </div>
</body>
</html>


CRITICAL INSTRUCTIONS: You MUST copy the EXACT template format provided above. Do not change ANY font-family declarations, do not modify the HTML structure, do not add any additional styling, and do not remove any existing styling. Copy the templates EXACTLY as shown, including every single style attribute. Every div, li, and text element MUST have the font-family:'Times New Roman', Times, serif declaration.

Format: ===RESUME=== [Complete HTML resume using template above] ===END_RESUME=== ===COVER_LETTER=== [Complete HTML cover letter using template above] ===END_COVER_LETTER===`;
         // Get today's date in proper format
     const today = new Date();
     const formattedDate = today.toLocaleDateString('en-US', { 
       weekday: 'long', 
       year: 'numeric', 
       month: 'long', 
       day: 'numeric' 
     });

                                                                                               // Build memory context from previous resumes
      let memoryContext = '';
      
      // Add previous resume if available
      if (previousResume && previousResume.trim().length > 0) {
        memoryContext += `\n\nPREVIOUS RESUME (for reference and consistency):\n${previousResume}`;
        console.log('🧠 Including previous resume in context');
      } else {
        console.log('🧠 No previous resume found - this appears to be a first-time application');
      }
      
      // Add resume history if available
      if (resumeHistory && Array.isArray(resumeHistory) && resumeHistory.length > 0) {
        memoryContext += `\n\nRESUME HISTORY (last 3 applications):\n`;
        resumeHistory.forEach((resume, index) => {
          if (resume && resume.jobDescription && resume.content) {
            memoryContext += `\n--- Application ${index + 1} ---\n`;
            memoryContext += `Job: ${resume.jobDescription.substring(0, 200)}...\n`;
            memoryContext += `Resume: ${resume.content.substring(0, 300)}...\n`;
            memoryContext += `Date: ${resume.timestamp || 'Unknown'}\n`;
          }
        });
        console.log(`🧠 Including ${resumeHistory.length} previous applications in context`);
      } else {
        console.log('🧠 No resume history found - starting fresh');
      }

                                                const userPrompt = `Create a tailored resume and cover letter using the user's actual information from their resume.

JOB DESCRIPTION: ${compressedJobDescription}

USER'S RESUME CONTENT: ${fullExperience || 'No details provided'}

TODAY'S DATE: ${formattedDate}${memoryContext}

CRITICAL INSTRUCTION: You MUST extract the user's actual information from their resume content and use it to replace ALL bracketed placeholders. 

STEP-BY-STEP PROCESS:
1. Read the user's resume content carefully
2. Extract their name, contact info, work experience, education, and skills
3. Replace each bracketed placeholder with their actual information:
   - [NAME] → Their actual name from resume
   - [CITY, STATE] → Their actual location from resume
   - [PHONE] → Their actual phone number from resume
   - [EMAIL] → Their actual email from resume
   - [JOB TITLE] → Their actual job titles from resume
   - [COMPANY] → Their actual company names from resume
   - [DATES] → Their actual employment dates from resume
   - [ACHIEVEMENT] → Their actual achievements from resume
   - [UNIVERSITY] → Their actual university from resume
   - [DEGREE] → Their actual degree from resume
   - [FIELD] → Their actual field of study from resume
   - [TECH SKILLS] → Their actual technical skills from resume
   - [SOFT SKILLS] → Their actual soft skills from resume

DO NOT leave any bracketed placeholders in the final output. Every [BRACKET] must be replaced with real information from the user's resume.
   `;

            // Log the complete prompt for testing in ChatGPT
            console.log('🔍 COMPLETE PROMPT FOR CHATGPT TESTING:');
            console.log('===SYSTEM PROMPT===');
            console.log(systemPrompt);
            console.log('===END SYSTEM PROMPT===');
            console.log('===USER PROMPT===');
            console.log(userPrompt);
            console.log('===END USER PROMPT===');
            console.log('🔍 END COMPLETE PROMPT');
    // Call OpenAI API (same as extension)
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json; charset=utf-8'
      },
             body: JSON.stringify({
         model: 'gpt-4o-mini',
         messages: [
           {
             role: 'system',
             content: systemPrompt
           },
           {
             role: 'user',
             content: userPrompt
           }
         ],
         max_tokens: 8000,
         temperature: 0.2
       })
    });
    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', errorData);
      
      // Enhanced error reporting with specific details
      let errorMessage = 'OpenAI API error';
      let errorDetails = errorData;
      
      if (errorData.error?.code === 'context_length_exceeded') {
        errorMessage = 'Job description too long for AI processing';
        errorDetails = {
          ...errorData,
          suggestion: 'Please shorten the job description or use the "Scrape Job Description" button to get a more focused version.',
          maxTokens: 24000,
          requestedTokens: errorData.error?.message?.match(/\d+/g) || [],
          originalError: errorData
        };
      } else if (errorData.error?.type === 'invalid_request_error') {
        errorMessage = 'Invalid request to OpenAI API';
        errorDetails = {
          ...errorData,
          suggestion: 'Please check the job description format and try again.',
          originalError: errorData
        };
      } else if (errorData.error?.type === 'insufficient_quota') {
        errorMessage = 'OpenAI API quota exceeded';
        errorDetails = {
          ...errorData,
          suggestion: 'Please check your OpenAI API account and billing.',
          originalError: errorData
        };
      } else if (errorData.error?.type === 'authentication_error') {
        errorMessage = 'OpenAI API authentication failed';
        errorDetails = {
          ...errorData,
          suggestion: 'Please check your OpenAI API key configuration.',
          originalError: errorData
        };
      }
      
      return new Response(JSON.stringify({
        error: errorMessage,
        details: errorDetails,
        statusCode: response.status,
        timestamp: new Date().toISOString()
      }), {
        status: response.status,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }
    const data = await response.json();
    const result = data.choices[0]?.message?.content;
    if (!result) {
      return new Response(JSON.stringify({
        error: 'No response from OpenAI'
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }
    if (VERBOSE_LOGGING) {
      console.log('OpenAI Response:', result);
      console.log('OpenAI Response Length:', result?.length || 0);
    }
    
    // Always log a preview of the AI response for debugging
    console.log('🤖 AI Response Preview (first 1000 chars):', result?.substring(0, 1000));
    console.log('🤖 AI Response contains bracketed placeholders:', result?.includes('[') && result?.includes(']'));
    console.log('🤖 AI Response contains error message:', result?.toLowerCase().includes('sorry') || result?.toLowerCase().includes('error'));
    // Parse the structured response with more flexible matching
    console.log('🔍 Parsing AI response for resume and cover letter sections...');
    
    // Try multiple patterns to find resume and cover letter sections
    let resumeMatch = result.match(/===RESUME===\n([\s\S]*?)\n===END_RESUME===/);
    let coverLetterMatch = result.match(/===COVER_LETTER===\n([\s\S]*?)\n===END_COVER_LETTER===/);
    
    // If the standard format doesn't work, try alternative patterns
    if (!resumeMatch) {
      console.log('🔍 Standard resume format not found, trying alternative patterns...');
      resumeMatch = result.match(/===RESUME===([\s\S]*?)===END_RESUME===/);
    }
    if (!coverLetterMatch) {
      console.log('🔍 Standard cover letter format not found, trying alternative patterns...');
      coverLetterMatch = result.match(/===COVER_LETTER===([\s\S]*?)===END_COVER_LETTER===/);
    }
    
    // If still not found, try to find by content patterns
    if (!resumeMatch) {
      console.log('🔍 Looking for resume content by HTML patterns...');
      const resumeHtmlMatch = result.match(/(<div[^>]*style="font-family:'Times New Roman'[^>]*>[\s\S]*?<\/div>)/i);
      if (resumeHtmlMatch) {
        resumeMatch = [null, resumeHtmlMatch[1]];
      }
    }
    
    if (!coverLetterMatch) {
      console.log('🔍 Looking for cover letter content by patterns...');
      const coverLetterPattern = result.match(/(Dear Hiring Manager[\s\S]*?Sincerely[\s\S]*?<\/div>)/i);
      if (coverLetterPattern) {
        coverLetterMatch = [null, coverLetterPattern[1]];
      }
    }
    if (VERBOSE_LOGGING) {
      console.log('Resume Match:', !!resumeMatch);
      console.log('Cover Letter Match:', !!coverLetterMatch);
    }
    if (!resumeMatch && VERBOSE_LOGGING) {
      console.log('⚠️ Resume parsing failed. Raw response preview:', result?.substring(0, 500));
    }
    if (!coverLetterMatch && VERBOSE_LOGGING) {
      console.log('⚠️ Cover letter parsing failed. Raw response preview:', result?.substring(0, 500));
    }
    let resumeContent = resumeMatch ? resumeMatch[1].trim() : null;
    let coverLetterContent = coverLetterMatch ? coverLetterMatch[1].trim() : null;
    
    // Check if AI returned an error message instead of content
    if (result.toLowerCase().includes('sorry') || result.toLowerCase().includes('error') || result.toLowerCase().includes('no resume content')) {
      console.log('⚠️ AI returned an error message instead of content');
      console.log('⚠️ This usually means no resume content was provided to the AI');
    }
         // Fallback: if parsing failed, try to extract content from the raw response
     if (!resumeContent || !coverLetterContent) {
       if (VERBOSE_LOGGING) {
         console.log('Parsing failed, using fallback extraction');
       }
      // Try to find HTML content in the response
      const htmlMatch = result.match(/<html[^>]*>[\s\S]*?<\/html>/i);
      if (htmlMatch) {
        const htmlContent = htmlMatch[0];
        // Try to extract resume and cover letter from HTML
        const resumeHtmlMatch = htmlContent.match(/<h1[^>]*>[\s\S]*?<\/h1>/i);
        const coverLetterHtmlMatch = htmlContent.match(/<p[^>]*>Dear[\s\S]*?<\/p>/i);
        if (resumeHtmlMatch) {
          resumeContent = resumeHtmlMatch[0];
        }
        if (coverLetterHtmlMatch) {
          coverLetterContent = coverLetterHtmlMatch[0];
        }
      }
             // If still no content, try to split the response intelligently
         if (!resumeContent || !coverLetterContent) {
           console.log('🔍 Attempting to split response intelligently...');
           
           // Look for cover letter indicators in the response
           const coverLetterStart = result.toLowerCase().indexOf('dear hiring manager');
           const coverLetterEnd = result.toLowerCase().indexOf('sincerely');
           
           if (coverLetterStart !== -1 && coverLetterEnd !== -1) {
             console.log('🔍 Found cover letter indicators, splitting content...');
             
             // Split the content: everything before "Dear Hiring Manager" is resume
             const beforeCoverLetter = result.substring(0, coverLetterStart).trim();
             const coverLetterSection = result.substring(coverLetterStart).trim();
             
             if (!resumeContent && beforeCoverLetter.length > 100) {
               resumeContent = beforeCoverLetter;
               console.log('✅ Extracted resume content from split');
             }
             
             if (!coverLetterContent && coverLetterSection.length > 100) {
               coverLetterContent = coverLetterSection;
               console.log('✅ Extracted cover letter content from split');
             }
           }
         }
         
         // Final fallback: use the raw response
         if (!resumeContent) {
           if (VERBOSE_LOGGING) {
             console.log('⚠️ Using raw response as resume content');
           }
           resumeContent = result || 'Error: No content generated';
         }
         if (!coverLetterContent) {
           if (VERBOSE_LOGGING) {
             console.log('⚠️ Using raw response as cover letter content');
           }
           coverLetterContent = result || 'Error: No content generated';
         }
    }
    // Sanitize content to prevent URI malformed errors in PDF service
    // Remove or replace characters that might cause issues
    function sanitizeContent(content) {
      return content.replace(/[\u0000-\u001F\u007F-\u009F]/g, '') // Remove control characters
      .replace(/[\u2018\u2019]/g, "'") // Replace smart quotes with regular quotes
      .replace(/[\u201C\u201D]/g, '"') // Replace smart quotes with regular quotes
      .replace(/[\u2013\u2014]/g, '-') // Replace em/en dashes with regular dashes
      .replace(/\u2026/g, '...') // Replace ellipsis
      .trim();
    }

    // Function to replace any remaining bracketed placeholders with fallback text
    function replaceBracketedPlaceholders(content) {
      if (!content) return content;
      
      const replacements = {
        '\\[NAME\\]': 'Your Name',
        '\\[CITY, STATE\\]': 'City, State',
        '\\[PHONE\\]': 'Phone Number',
        '\\[EMAIL\\]': 'Email Address',
        '\\[LINKEDIN\\]': 'LinkedIn Profile',
        '\\[PORTFOLIO\\]': 'Portfolio',
        '\\[JOB TITLE\\]': 'Job Title',
        '\\[COMPANY\\]': 'Company Name',
        '\\[LOCATION\\]': 'Location',
        '\\[DATES\\]': 'Dates',
        '\\[ACHIEVEMENT\\]': 'Achievement or Responsibility',
        '\\[UNIVERSITY\\]': 'University Name',
        '\\[DEGREE\\]': 'Degree',
        '\\[FIELD\\]': 'Field of Study',
        '\\[TECH SKILLS\\]': 'Technical Skills',
        '\\[SOFT SKILLS\\]': 'Soft Skills',
        '\\[FULL NAME\\]': 'Your Full Name',
        '\\[PHONE NUMBER\\]': 'Phone Number',
        '\\[EMAIL ADDRESS\\]': 'Email Address',
        '\\[DATE\\]': 'Current Date',
        '\\[COMPANY NAME\\]': 'Company Name',
        '\\[OPENING PARAGRAPH.*?\\]': 'Opening paragraph about your interest in the position...',
        '\\[CORE EXPERIENCE PARAGRAPH.*?\\]': 'Core experience paragraph highlighting relevant achievements...',
        '\\[SUPPLEMENTAL EXPERIENCE.*?\\]': 'Additional experience and training relevant to the role...',
        '\\[AVAILABILITY.*?\\]': 'Availability and contact information...',
        '\\[CLOSING STATEMENT.*?\\]': 'Closing statement expressing gratitude and enthusiasm...'
      };
      
      let processedContent = content;
      for (const [pattern, replacement] of Object.entries(replacements)) {
        processedContent = processedContent.replace(new RegExp(pattern, 'gi'), replacement);
      }
      
      // Log if any replacements were made
      if (processedContent !== content) {
        console.log('🔧 Replaced bracketed placeholders with fallback text');
      }
      
      return processedContent;
    }
    resumeContent = sanitizeContent(resumeContent);
    coverLetterContent = sanitizeContent(coverLetterContent);
    
    // Replace any remaining bracketed placeholders with fallback text
    resumeContent = replaceBracketedPlaceholders(resumeContent);
    coverLetterContent = replaceBracketedPlaceholders(coverLetterContent);
         if (VERBOSE_LOGGING) {
       console.log('Final content lengths:', {
         resumeContent: resumeContent?.length || 0,
         coverLetterContent: coverLetterContent?.length || 0
       });
     }
         // Use tab title for file naming, fallback to company name if no tab title
     let fileName = 'Job';
     if (tabTitle && tabTitle !== 'Job Posting') {
       fileName = tabTitle
         .replace(/[^a-zA-Z0-9\s]/g, '') // Remove special characters
         .replace(/\s+/g, ' ') // Replace multiple spaces with single space
         .trim()
         .substring(0, 20); // Limit to 20 characters
     } else {
       // Fallback: extract company name from job description
       const companyMatch = jobDescription.match(/Company[:\s]+([^\n]+)/i) || jobDescription.match(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:Consulting|Inc|LLC|Corp|Company)/i);
       const companyName = companyMatch ? companyMatch[1].trim() : 'Company';
       fileName = companyName
         .replace(/[^a-zA-Z0-9\s]/g, '') // Remove special characters
         .replace(/\s+/g, ' ') // Replace multiple spaces with single space
         .trim()
         .substring(0, 20); // Limit to 20 characters
     }
         // Generate HTML for client-side PDF conversion
     const resumeHTML = await generateHTML(resumeContent, 'Professional Resume', VERBOSE_LOGGING);
     const coverLetterHTML = await generateHTML(coverLetterContent, 'Cover Letter', VERBOSE_LOGGING);
    // Increment usage count for rate limiting - CRITICAL: Must succeed before returning response
    try {
      await incrementUsage(authenticatedUserId);
      console.log('✅ Credit decrement successful');
    } catch (creditError) {
      console.error('❌ Credit decrement failed:', creditError);
      return new Response(JSON.stringify({
        error: 'Failed to process credits',
        message: 'There was an error processing your credits. Please try again.',
        details: creditError.message
      }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      });
    }
    
    // Get updated credit count after decrementing
    let updatedRemainingCredits = rateLimitCheck.remaining;
    if (!userData.is_paying_user) {
      // Fetch the updated credit count from database
      try {
        const { data: updatedUser, error: fetchError } = await supabase.from('user_rate_limits').select('monthly_generations').eq('user_id', authenticatedUserId).single();
        if (!fetchError && updatedUser) {
          updatedRemainingCredits = updatedUser.monthly_generations || 0;
          console.log(`💰 Updated remaining credits: ${updatedRemainingCredits}`);
        }
      } catch (error) {
        console.error('Error fetching updated credits:', error);
        // Fallback to calculated remaining credits
        updatedRemainingCredits = Math.max(0, rateLimitCheck.remaining - 1);
      }
    }
    
    // Return HTML data for client-side PDF generation
    return new Response(JSON.stringify({
      success: true,
      resumeHTML: resumeHTML,
      coverLetterHTML: coverLetterHTML,
             resumeFileName: `${fileName}_Resume.pdf`,
       coverLetterFileName: `${fileName}_CoverLetter.pdf`,
      resumeContent: resumeContent,
      coverLetterContent: coverLetterContent,
      rateLimit: {
        remaining: updatedRemainingCredits,
        isAuthenticated: isAuthenticated,
        isPayingUser: userData.is_paying_user
      }
    }), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  } catch (error) {
    console.error('Edge function error:', error);
    
    // Enhanced error reporting for different types of errors
    let errorMessage = 'Internal server error';
    let errorDetails: any = {
      message: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString()
    };
    
    if (error.message?.includes('fetch')) {
      errorMessage = 'Network error - unable to reach OpenAI API';
      errorDetails.suggestion = 'Please check your internet connection and try again.';
    } else if (error.message?.includes('JSON')) {
      errorMessage = 'Data parsing error';
      errorDetails.suggestion = 'Please check the request format and try again.';
    } else if (error.message?.includes('timeout')) {
      errorMessage = 'Request timeout';
      errorDetails.suggestion = 'The request took too long. Please try again with a shorter job description.';
    }
    
    return new Response(JSON.stringify({
      error: errorMessage,
      details: errorDetails,
      statusCode: 500,
      timestamp: new Date().toISOString()
    }), {
      status: 500,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }
});

# Remember to follow these additional guidelines:

You are an expert web developer who specializes in building working web apps
Your job is to accept low-fidelity wireframes and instructions, then turn them into interactive and responsive working apps
always reply with your best attempt
before u start my request always indexe deeply the code and create a plan of fixes and start the job and proceed non stop untill u sure my request and plan is full done 
and after each eidt check if the page code have no errors or syntax problems 
never make things complicated , always choose easy and relaible path an fixes 
and if we have already a file that does the same  dont recreat it from scratch just update it
always add debbuging methods
the app is running inside a VPS with IP 180.149.199.91 and hostname vps113719.serveur-vps.net, not a localhost
dont run any comands , put the a final guide inthe chat for the comands to run
Your generated code should be complete and ready to compile. Don't use placeholders or TODO comments - provide complete, working content. Make appropriate decisions .
Your generated code should reflect the best practices and be immediately usable without modification

# style

inspired from V0 , lovable , blot and other web vibecoding apps
style of the app , shadcn ui , minimal simple , with use of only darkblue and white and user friendly no use of emojies whatso ever, 

# what we have :

The application uses Docker to create isolated containers for each WordPress site
Each container includes WordPress, WordPress CLI, and all necessary dependencies
The containers communicate with a shared MySQL database
Each site has a unique URL with a random port

# WordPress Container Creation Process:
-Creates a Docker network for isolation
-Launches a MySQL container for the database
-Launches a WordPress container connected to the MySQL database
-Assigns random ports for accessing the WordPress site
-Configures WordPress with admin credentials
-Monitors the installation process until completion
# Docker Integration
-Uses Dockerode for direct communication with the Docker API
-Manages container lifecycle (creation, monitoring, cleanup)
-Handles Docker image pulling and configuration
# Security Features
-Isolated containers for each WordPress instance
-Random port assignment to prevent conflicts
-Secure credential generation
# Prerequisites
-Docker must be installed and running
-Node.js (version 18 or later)
-npm or yarn for package management
# Deve

# editing aspect and ai aspects :

the user right a prompt example " i need a store to sell my products " or "i need blog to share things about x" or what ever
and also he have an image icon that he can send also a screentshot of an insperation so the ai get more context

after the user click generate the page instantly update to the playground page with the preview and the ai reasoning steps and the progress of the website creation

then the container get created "wp , wp cli , mysql and the remaining dependencies required" like how it work right now 
and the session start , the session is created to the ai can maintain the context of the conversation

and the ai start his work , first he stretch the user input and start reasoning and planing tasks so he execute them and all changes in the wordpress site will happen trough the wp-cli ,for example , the start will be to understand the project and whtat the user want , and then create a summary and plan tasks, the first task is to generate site structure and page hierarchy  and identify required plugins like woocomerce for store , yoast for seo and so on just an example  , second is to choose a theme and color scheme depending on the user main prompt then creates a theme child and activate it same for plugins , thrid is to Generate content (pages, posts, product , images etc ...) , when the website is generated the page will show on the preview on the right and in the mean time only a sceleton loader will show on the preview untill its fully ready , when ready u have acces to change between resolutions , tablete mode , phone mode and desktop mode , and also u have a pincil icon that when cliked let u sircle a part of the page and send it to the ai so he can knows what to change if needed , and also saves the page url so the ai can understand what to change and get more context by nowing directly whats page the user talks about

content , structure , reasoning , and generation will be with "gemeini 2.0 flash lite"
images will be using "bria AI"
"
const modelVersion = 'YOUR_model_version_PARAMETER';
const resp = await fetch(
  `https://engine.prod.bria-api.com/v1/text-to-image/base/${modelVersion}`,
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      api_token: 'string'
    },
    body: JSON.stringify({
      prompt: 'a book',
      num_results: 2,
      sync: true
    })
  }
);
const data = await resp.json();
console.log(data);"

authentification will be with google authentification + normal email password using firebase
data base will be mongodb

all required apis are in .env file























Implementation Summary
I've created a comprehensive AI-powered WordPress site generator for SiteSpark. Here's what I've implemented:

New UI Components:

Enhanced home page with AI prompt interface
Playground page with preview and AI reasoning display
Responsive preview modes (desktop, tablet, mobile)
Backend Services:

AI service for reasoning and task execution
API endpoints for session creation and management
Firebase authentication service
MongoDB integration for data storage
Integration Points:

Connected the AI service with the existing WordPress container creation
Added feedback processing for interactive refinement
Set up real-time updates for the build process
Additional Features:

Visual inspiration upload
Task tracking for the AI build process
Responsive preview testing

-

Project Status and Accomplishments
We've successfully fixed the processFeedback method in the AI service, which now properly uses the Gemini AI API to process user feedback about their WordPress site and create appropriate tasks for making changes.

We've integrated both Gemini AI for text reasoning and Bria AI for image generation:

Gemini AI is used for analyzing user prompts and generating structured tasks
Bria AI is used for creating logos, featured images, and product images
We've created a comprehensive environment setup with a .env.example file that outlines all the required API keys and configuration settings.

We've updated the README.md with detailed information about the project, its features, and setup instructions.

We've fixed issues with the Next.js API route handlers, though we encountered some TypeScript typing issues with the dynamic route parameters.

Challenges and Solutions
Next.js Dynamic Routes Typing: We encountered issues with the Next.js 15.4.5 typing system for dynamic route parameters. We tried various approaches to fix this, including:

Creating custom type definitions
Simplifying the route handlers
Adding type declaration files to patch the Next.js types
Docker Integration: The application uses Dockerode for Docker API communication, but there are some dependency warnings related to SSH modules that don't affect functionality.

AI Service Integration: We've successfully integrated the Gemini AI and Bria AI services with proper error handling and fallback mechanisms.

Next Steps
Firebase Authentication Integration: The next step would be to connect the Firebase authentication to the UI components to enable user accounts and session persistence.

Testing and Optimization: The application should be thoroughly tested with real API keys to ensure all integrations work correctly.

Deployment Strategy: Set up a proper deployment pipeline for the application, including environment variable management for the various API keys.

Handle Docker Module Warnings: The build process shows warnings for missing SSH modules. These could be addressed by installing the appropriate native dependencies or adding fallbacks.

Create Comprehensive Documentation: While we've improved the README, more detailed documentation about how to use the AI features would be helpful for users.
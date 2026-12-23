import type { SiteConfig, SiteContent } from "../types";

export const SITE_CONFIG: SiteConfig = {
  title: "Gabriel Sanson — Data Scientist",
  author: "Gabriel Sanson",
  description:
   `Data Scientist in Atlanta, USA. 


    Currently working at Visa Consulting and Analytics team helping Visa merchants clients with actionable insights from VisaNet data.`,
  lang: "en",
  siteLogo: "/gabe_mini.png",
  navLinks: [
    { text: "About", href: "#about" },
    { text: "Projects", href: "#projects" },
    { text: "Experience", href: "#experience" },
  ],
  socialLinks: [
    { text: "LinkedIn", href: "https://www.linkedin.com/in/gabriel-sanson/" },
    { text: "Github", href: "https://github.com/gabrielesansonc" },
    { text: "Instagram", href: "https://www.instagram.com/footfig/" },
    { text: "Tik Tok", href: "https://www.tiktok.com/@gabrielsanson3" },
  ],
  socialImage: "/gabriel-preview.png",
  canonicalURL: "https://gabesportfolio.vercel.app",
};

export const SITE_CONTENT: SiteContent = {
  hero: {
    name: "Gabriel Sanson",
    specialty: "Data Scientist",
    summary:
      "Data Scientist in Atlanta, USA.\nCurrently working at Visa Consulting and Analytics team helping Visa merchants clients with actionable insights from VisaNet data.",
    email: "gabrielesansonc@gmail.com",
  },
  experience: [
    {
      company: "Visa",
      position: "Data Scientist",
      startDate: "May 2025",
      endDate: "Present",
      summary: [
        "Led 10+ end-to-end analytics projects for major merchant clients, analyzing VisaNet transaction data to identify customer trends and deliver clear, actionable recommendations—contributing $1.5M+ in consulting revenue",
        "Built an optimization model to meet Visa’s compliance rules, to ensure client datasets could be shared safely and without restrictions enabling the onboarding of multiple new clients",
        "Created in-house models to predict key demographic attributes (such as age, income levels, and spending patterns) directly from VisaNet transaction behaviors, removing the limitations of third-party datasets and allowing insights for both credit and debit customers",
      ],
    },
    {
      company: "RippleWorks",
      position: "Data Scientist",
      startDate: "Jan 2025",
      endDate: "Mar 2025",
      summary: [
        "Designed and deployed an AI pipeline for the U.S. Space & Rocket Center, leveraging dynamic survey classification, sentiment analysis, and LLM-based summarization, securing a $65K annual contract",
        "Built a scalable Databricks SQL database and custom ETL pipeline, automating data ingestion and transformation for AI-driven insights",
        "Developed a reusable NLP python package for survey data and text responses, standardizing classification, sentiment analysis, and summarization workflows reducing manual effort",
        "Secured a major enterprise client with a $100K+ annual contract by integrating Garmin’s webhook API, enhancing Rippleworx’s product with employee sleep and exercise data",
      ],
    },
    {
      company: "BestBuy",
      position: "Data Science Intern",
      startDate: "Jun 2024",
      endDate: "Aug 2024",
      summary: [
       "Led a customer churn analysis model by leveraging customer comments and large language models (LLMs) to identify key drivers of churn, providing actionable insights for retention strategies",
       "Build Logistics Regression model using LLM extracted features to rank the importance of customer issues",
      ],
    },
    {
      company: "Bradesco Bank",
      position: "Data Analyst",
      startDate: "Nov 2022",
      endDate: "Jun 2023",
      summary: [
        "Developed ARIMA model to predict P&L data, resulting in more accurate financial budgeting and resource allocation",
        "Conducted customer churn analysis of online investment platform using logistic regression, driving an increase of assets under management by 50%",
      ],
    },
  ],
  // Every project here is pinned to the cork board. `deskSpot` also makes it the
  // one highlight that pops up over that object while you scroll: one for the
  // ball under the desk, one for the phone on it.
  projects: [
    {
      name: "World Cup 2026 Montecarlo Simulation",
      summary: "AI and simulation approach in predicting World Cup 2026 outcomes.",
      tag: "Monte Carlo",
      outcome: "Five AI models set the odds, then you play out the tournament.",
      linkPreview: "https://world-cup-simulator-nine.vercel.app",
      linkSource: "https://github.com/gabrielesansonc/world_cup_simulator",
      image: "/wc.png",
    },
    {
      name: "Demystifying xG in Football",
      summary: "This visualization simplifies the famous xG metric in soccer.",
      tag: "Interactive",
      outcome: "Click anywhere on the pitch to see the chance of a goal.",
      linkPreview: "https://demistifying-xg-viz.vercel.app",
      linkSource: "https://github.com/gabrielesansonc/demistifying_xg_viz",
      image: "/xg.png",
    },
    {
      name: "Football Match Outcome Predictor",
      summary: "A webpage that uses machine learning to make result predictions on La Liga and EPL matches.",
      tag: "Live odds",
      outcome: "Live, with odds for this week's matches.",
      linkPreview: "https://epl-laliga-match-predictor.vercel.app",
      linkSource: "https://github.com/gabrielesansonc/epl_laliga_match_predictor",
      image: "/predictions.png",
      deskSpot: "ball",
    },
    {
      name: "Portfolio Risk-Return Simulator",
      summary: "A Portfolio Simulator inspired by Markowitz’s Portfolio Theory.",
      tag: "Interactive",
      outcome: "Pick S&P 500 stocks and watch the efficient frontier take shape.",
      linkPreview: "https://gabrielesansonc.github.io/ModernPortfolioTheoryViz/",
      linkSource: "https://github.com/gabrielesansonc/ModernPortfolioTheoryViz",
      image: "/portfolio.png",
      deskSpot: "phone",
    },
    // {
    //   name: "Wine Preference Predictive Calculator",
    //   summary: "A wine preference calculator that predicts if my wife is going to like a new wine or not",
    //   linkPreview: "https://winecalculator.streamlit.app",
    //   linkSource: "https://github.com/gabrielesansonc/wine",
    //   image: "/wine.png",
    // },
    {
      name: "Betting Market Simulation",
      summary: "This is a simulation that helped me understand intuition behind how betting markets (and the stock market) work.",
      tag: "Simulation",
      outcome: "Shows how prices form and how the exchange makes its money.",
      linkPreview: "https://gabrielesansonc.github.io/market_simulation/",
      linkSource: "https://github.com/gabrielesansonc/market_simulation",
      image: "/kalshi.png",
    },
  ],
  // Pinned to the cork board, followed by the projects above. `tag` is the
  // short label on the small phone cards; keep it to two or three words.
  moreProjects: [
    {
      name: "Jimmy",
      summary: "A gym tracker for iPhone and Apple Watch that suggests your next set from your own numbers.",
      tag: "On the App Store",
      outcome: "Live on the App Store.",
      image: "/desk/shot-jimmy.webp",
      links: [
        { text: "App Store", href: "https://apps.apple.com/app/id6777457788" },
        { text: "Website", href: "https://jimmy-web-five.vercel.app" },
      ],
      privateCode: true,
    },
    {
      name: "Barça Possession Challenge",
      summary: "Models that tell who has the ball in every frame of a match, for FC Barcelona and Metrica Sports' More than a Hack.",
      tag: "Top 5%",
      outcome: "Ranked in the top 5%.",
      image: "/desk/shot-barca.webp",
      links: [{ text: "GitHub", href: "https://github.com/gabrielesansonc/barca_possesion_competition" }],
    },
    {
      name: "Portfolio Doctor",
      summary: "Upload your Robinhood history and see, in plain English, how your investments really did against the market.",
      tag: "Live and free",
      outcome: "Live and free to use.",
      image: "/desk/shot-doctor.webp",
      links: [
        { text: "Open app", href: "https://portfolio-doctor-kappa.vercel.app" },
        { text: "GitHub", href: "https://github.com/gabrielesansonc/portfolio_doctor" },
      ],
    },
    {
      name: "Ukulele Songbook",
      summary: "Clean chord sheets that listen to you sing and scroll along with your voice.",
      tag: "Listens to you sing",
      outcome: "Live, with the songs I play.",
      image: "/desk/shot-ukulele.webp",
      links: [{ text: "Open app", href: "https://ukulele-songbook.vercel.app" }],
      privateCode: true,
    },
    {
      name: "Name That LLM",
      summary: "Paste a text and it guesses which of 18 AI models wrote it. This is the version that runs on just a MacBook, with no fine-tuning, from my Kaggle entry.",
      tag: "Try it live",
      outcome: "Names the exact model 41% of the time; guessing gets under 6%.",
      image: "/desk/shot-llm.webp",
      links: [
        { text: "Try it", href: "https://name-that-llm.vercel.app" },
        { text: "Competition", href: "https://www.kaggle.com/competitions/name-that-llm" },
      ],
      privateCode: true,
    },
    {
      name: "Smart Home",
      summary: "One 3D model of my home that controls the lights, TVs, music, thermostat and vacuum, with its own voice assistant.",
      tag: "Raspberry Pi",
      outcome: "Runs on a Raspberry Pi wall screen, a Mac and an iPhone.",
      image: "/desk/shot-home.webp",
      imageAlt: "The 3D model of my home on a Raspberry Pi wall screen",
      privateCode: true,
    },
    {
      name: "Quai",
      summary: "An AI agent for long-term holding. Each week it checks my portfolio against my target mix and suggests where new money should go.",
      tag: "Buy and hold",
      outcome: "Built to buy and hold, not to trade. Nothing happens without my approval.",
      image: "/desk/shot-quai.webp",
      imageAlt: "Quai waiting for me to approve or reject this week's proposal",
      privateCode: true,
    },
    {
      name: "Wine Calculator",
      summary: "Predicts whether my wife will like a new wine from its price, rating and taste profile.",
      tag: "Predicts her taste",
      outcome: "Gives the odds before we buy the bottle.",
      image: "/desk/shot-wine.webp",
      imageAlt: "Illustration of a glass of wine next to a prediction curve",
      links: [{ text: "GitHub", href: "https://github.com/gabrielesansonc/wine" }],
    },
  ],
  about: {
    description: `
      I'm a Data Scientist who loves digging into data to uncover cool insights. Whether it's for work, personal projects, or just out of curiosity. I enjoy using my skills to solve problems and make sense of the world around me.
    `,
    image: "/gabe_goat.png",
  },
  education: [
    {
      school: "Georgia Institute of Technology",
      degree: "Master of Science",
      field: "Data Science",
      startYear: "2023",
      endYear: "2024",
      startDate: "Aug 2023",
      endDate: "Dec 2024",
      gpa: "3.9",
      location: "Atlanta, GA",
      logo: "georgia-tech",
      colors: { primary: "#B3A369", secondary: "#003057" },
    },
    {
      school: "The Pennsylvania State University",
      degree: "Bachelor of Science",
      field: "Industrial Engineering",
      startYear: "2017",
      endYear: "2021",
      startDate: "Aug 2017",
      endDate: "May 2021",
      gpa: "3.8",
      location: "State College, PA",
      logo: "penn-state",
      colors: { primary: "#1E407C", secondary: "#96BEE6" },
    },
  ],
};

// #5755ff

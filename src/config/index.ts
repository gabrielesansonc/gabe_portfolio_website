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
  projects: [
    {
      name: "World Cup 2026 Montecarlo Simulation",
      summary: "AI and simulation approach in predicting World Cup 2026 outcomes.",
      linkPreview: "https://world-cup-simulator-nine.vercel.app",
      linkSource: "https://github.com/gabrielesansonc/world_cup_simulator",
      image: "/wc.png",
      deskSpot: "ball",
    },
    {
      name: "Demystifying xG in Football",
      summary: "This visualization simplifies the famous xG metric in soccer.",
      linkPreview: "https://demistifying-xg-viz.vercel.app",
      linkSource: "https://github.com/gabrielesansonc/demistifying_xg_viz",
      image: "/xg.png",
      deskSpot: "ball",
    },
    {
      name: "Football Match Outcome Predictor",
      summary: "A webpage that uses machine learning to make result predictions on La Liga and EPL matches.",
      linkPreview: "https://epl-laliga-match-predictor.vercel.app",
      linkSource: "https://github.com/gabrielesansonc/epl_laliga_match_predictor",
      image: "/predictions.png",
      deskSpot: "ball",
    },
    {
      name: "Portfolio Risk-Return Simulator",
      summary: "A Portfolio Simulator inspired by Markowitz’s Portfolio Theory.",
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
      linkPreview: "https://gabrielesansonc.github.io/market_simulation/",
      linkSource: "https://github.com/gabrielesansonc/market_simulation",
      image: "/kalshi.png",
      deskSpot: "phone",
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

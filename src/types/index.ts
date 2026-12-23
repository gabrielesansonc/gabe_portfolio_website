export interface SiteConfig extends HeaderProps {
  title: string;
  description: string;
  lang: string;
  author: string;
  socialLinks: { text: string; href: string }[];
  socialImage: string;
  canonicalURL?: string;
}

export interface SiteContent {
  hero: HeroProps;
  experience: ExperienceProps[];
  projects: ProjectProps[];
  /** Only on the hidden cork board, which also shows `projects`. */
  moreProjects?: BoardProject[];
  about: AboutProps;
  education?: EducationProps[];
}

export interface EducationProps {
  school: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
  /** Month and year, for the diploma (for example "Aug 2023"). */
  startDate?: string;
  endDate?: string;
  gpa?: string;
  location?: string;
  /** Which school emblem the diploma draws. */
  logo?: "georgia-tech" | "penn-state";
  /** Colors for the diploma on the desk wall. */
  colors?: { primary: string; secondary: string };
}

export interface HeroProps {
  name: string;
  specialty: string;
  summary: string;
  email: string;
}

export interface ExperienceProps {
  company: string;
  position: string;
  startDate: string;
  endDate: string;
  summary: string | string[];
}

export interface ProjectProps {
  name: string;
  summary: string;
  /** One sentence on the result, for its card on the cork board. */
  outcome?: string;
  /** Two or three words for its small card on phones. */
  tag?: string;
  image: string;
  linkPreview?: string;
  linkSource?: string;
  /** Makes it the highlight that pops up over the ball under the desk or the phone on it. Use each spot once; every project is on the cork board either way. */
  deskSpot?: "ball" | "phone";
}

export interface BoardProject {
  name: string;
  /** One sentence: what it is. */
  summary: string;
  /** One sentence: how it turned out. */
  outcome?: string;
  /** Two or three words for its small card on phones. */
  tag?: string;
  image?: string;
  /** Describes the image when it isn't a plain screenshot. */
  imageAlt?: string;
  links?: { text: string; href: string }[];
  /** The code isn't public; the card says so instead of linking to it. */
  privateCode?: boolean;
}

export interface AboutProps {
  description: string;
  image: string;
}

export interface HeaderProps {
  siteLogo: string;
  navLinks: { text: string; href: string }[];
}

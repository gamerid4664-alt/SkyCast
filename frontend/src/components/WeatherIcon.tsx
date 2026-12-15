import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from "lucide-react";

interface WeatherIconProps {
  icon: string;
  className?: string;
}

export function WeatherIcon({ icon, className = "h-5 w-5" }: WeatherIconProps) {
  switch (icon) {
    case "sun":
      return <Sun className={`${className} text-solar`} aria-hidden="true" />;
    case "moon":
      return <Moon className={`${className} text-skylix`} aria-hidden="true" />;
    case "cloud-sun":
      return <CloudSun className={`${className} text-solar`} aria-hidden="true" />;
    case "cloud-moon":
      return <CloudMoon className={`${className} text-skylix`} aria-hidden="true" />;
    case "cloud-fog":
      return <CloudFog className={`${className} text-text-secondary`} aria-hidden="true" />;
    case "cloud-drizzle":
      return <CloudDrizzle className={`${className} text-sky`} aria-hidden="true" />;
    case "cloud-rain":
      return <CloudRain className={`${className} text-sky`} aria-hidden="true" />;
    case "cloud-snow":
      return <CloudSnow className={`${className} text-sky`} aria-hidden="true" />;
    case "cloud-lightning":
      return <CloudLightning className={`${className} text-solar`} aria-hidden="true" />;
    case "cloud":
    default:
      return <Cloud className={`${className} text-text-secondary`} aria-hidden="true" />;
  }
}

from pydantic import BaseModel


class LocationResult(BaseModel):
    """Normalized geocoding location item."""

    id: int
    name: str
    region: str = ""
    country: str = ""
    latitude: float
    longitude: float
    timezone: str = "auto"


class CurrentWeather(BaseModel):
    """Current meteorological telemetry for a coordinate pair."""

    time: str
    temperature_2m: float
    apparent_temperature: float
    relative_humidity_2m: int
    wind_speed_10m: float
    wind_direction_10m: int | None = None
    visibility: int | None = None
    is_day: int
    weather_code: int
    condition: str
    icon: str


class AirQuality(BaseModel):
    """Normalized US Air Quality Index and particulate readings."""

    us_aqi: int | None = None
    category: str
    pm2_5: float | None = None
    pm10: float | None = None


class HourlyForecast(BaseModel):
    """Single hourly forecast entry in the 24-hour trajectory."""

    time: str
    temp: float
    rain_prob: int
    condition: str
    icon: str


class DailyForecast(BaseModel):
    """Single daily outlook entry in the 7-day forecast."""

    date: str
    temp_max: float
    temp_min: float
    uv_max: float
    rain_prob_max: int
    sunrise: str
    sunset: str
    condition: str
    icon: str


class ForecastResponse(BaseModel):
    """Aggregated forecast and air quality response matching API spec."""

    timezone: str
    cached: bool = False
    current: CurrentWeather
    aqi: AirQuality | None = None
    hourly: list[HourlyForecast]
    daily: list[DailyForecast]

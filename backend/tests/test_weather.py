import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from main import app
from services.cache import forecast_cache, make_forecast_key
from services.weather import get_aqi_category, normalize_wmo_code


class WeatherServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        forecast_cache.clear()

    def test_wmo_normalization_day_and_night(self) -> None:
        self.assertEqual(normalize_wmo_code(0, 1), ("Clear sky", "sun"))
        self.assertEqual(normalize_wmo_code(0, 0), ("Clear sky", "moon"))
        self.assertEqual(normalize_wmo_code(2, 1), ("Partly cloudy", "cloud-sun"))
        self.assertEqual(normalize_wmo_code(2, 0), ("Partly cloudy", "cloud-moon"))
        self.assertEqual(normalize_wmo_code(95, 1), ("Thunderstorm", "cloud-lightning"))
        self.assertEqual(normalize_wmo_code(999, 1), ("Unknown", "cloud"))

    def test_aqi_categories(self) -> None:
        self.assertEqual(get_aqi_category(None), "Unavailable")
        self.assertEqual(get_aqi_category(42), "Good")
        self.assertEqual(get_aqi_category(85), "Moderate")
        self.assertEqual(get_aqi_category(120), "Unhealthy for Sensitive Groups")
        self.assertEqual(get_aqi_category(180), "Unhealthy")
        self.assertEqual(get_aqi_category(250), "Very Unhealthy")
        self.assertEqual(get_aqi_category(350), "Hazardous")

    def test_forecast_cache_key_normalization(self) -> None:
        self.assertEqual(make_forecast_key(-0.001, 0.001), "wx:0.00:0.00")
        self.assertEqual(make_forecast_key(9.9312, 76.2673), "wx:9.93:76.27")

    def test_search_validation_and_mapping(self) -> None:
        mock_payload = {
            "results": [
                {
                    "id": 1269843,
                    "name": "Kochi",
                    "admin1": "Kerala",
                    "country": "India",
                    "latitude": 9.9312,
                    "longitude": 76.2673,
                    "timezone": "Asia/Kolkata",
                }
            ]
        }

        class DummyResp:
            status_code = 200

            def raise_for_status(self) -> None:
                return None

            def json(self) -> dict:
                return mock_payload

        with TestClient(app) as client:
            short = client.get("/api/search?q=a")
            self.assertEqual(short.status_code, 422)

            with patch.object(
                app.state.http_client, "get", new=AsyncMock(return_value=DummyResp())
            ):
                res = client.get("/api/search?q=Kochi")
                self.assertEqual(res.status_code, 200)
                data = res.json()
                self.assertEqual(len(data), 1)
                self.assertEqual(data[0]["region"], "Kerala")
                self.assertEqual(data[0]["country"], "India")

    def test_forecast_caches_and_degrades_aqi_gracefully(self) -> None:
        wx_payload = {
            "timezone": "Asia/Kolkata",
            "current": {
                "time": "2026-12-15T12:30",
                "temperature_2m": 31.2,
                "apparent_temperature": 35.4,
                "relative_humidity_2m": 68,
                "wind_speed_10m": 14.5,
                "wind_direction_10m": 210,
                "visibility": 10000,
                "is_day": 1,
                "weather_code": 2,
            },
            "hourly": {
                "time": [f"2026-12-15T{h:02d}:00" for h in range(24)]
                + [f"2026-12-16T{h:02d}:00" for h in range(24)],
                "temperature_2m": [30.0 + (h % 5) for h in range(48)],
                "precipitation_probability": [10 for _ in range(48)],
                "weather_code": [2 for _ in range(48)],
                "is_day": [1 for _ in range(48)],
            },
            "daily": {
                "time": [f"2026-12-{15 + d:02d}" for d in range(7)],
                "temperature_2m_max": [32.5 for _ in range(7)],
                "temperature_2m_min": [24.1 for _ in range(7)],
                "uv_index_max": [8.4 for _ in range(7)],
                "precipitation_probability_max": [20 for _ in range(7)],
                "sunrise": [f"2026-12-{15 + d:02d}T06:34" for d in range(7)],
                "sunset": [f"2026-12-{15 + d:02d}T18:08" for d in range(7)],
                "weather_code": [2 for _ in range(7)],
            },
        }

        async def fake_get_json(_client, url, _params):
            if "air-quality" in url:
                raise RuntimeError("AQI upstream down")
            return wx_payload

        with TestClient(app) as client:
            with patch("services.weather._get_json", side_effect=fake_get_json):
                r1 = client.get("/api/forecast?lat=9.9312&lon=76.2673")
                self.assertEqual(r1.status_code, 200)
                body1 = r1.json()
                self.assertFalse(body1["cached"])
                self.assertIsNone(body1["aqi"])
                self.assertEqual(len(body1["hourly"]), 24)
                self.assertEqual(body1["hourly"][0]["time"], "2026-12-15T12:00")
                self.assertEqual(len(body1["daily"]), 7)
                self.assertEqual(body1["current"]["condition"], "Partly cloudy")

                r2 = client.get("/api/forecast?lat=9.9312&lon=76.2673")
                self.assertEqual(r2.status_code, 200)
                self.assertTrue(r2.json()["cached"])


if __name__ == "__main__":
    unittest.main()

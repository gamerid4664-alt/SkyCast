import os
import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient
import httpx

from main import app
from services.cache import briefing_cache
from services.skylix import generate_dynamic_chips, trim_weather_context

SAMPLE_CONTEXT = {
    "timezone": "Asia/Kolkata",
    "current": {
        "time": "2026-12-15T12:30",
        "temperature_2m": 31.2,
        "apparent_temperature": 35.4,
        "relative_humidity_2m": 68,
        "wind_speed_10m": 14.5,
        "is_day": 1,
        "weather_code": 2,
        "condition": "Partly cloudy",
        "icon": "cloud-sun",
    },
    "aqi": {
        "us_aqi": 48,
        "category": "Good",
        "pm2_5": 11.4,
        "pm10": 22.1,
    },
    "hourly": [
        {
            "time": f"2026-12-15T{h:02d}:00",
            "temp": 30.0 - (h - 12) * 0.4,
            "rain_prob": 20 if h != 18 else 15,
            "condition": "Partly cloudy",
            "icon": "cloud-sun",
        }
        for h in range(12, 24)
    ]
    + [
        {
            "time": f"2026-12-16T{h:02d}:00",
            "temp": 25.0 + h * 0.3,
            "rain_prob": 10,
            "condition": "Clear sky",
            "icon": "sun",
        }
        for h in range(0, 18)
    ],
    "daily": [
        {
            "date": f"2026-12-{15 + d:02d}",
            "temp_max": 32.5,
            "temp_min": 24.1,
            "uv_max": 8.4,
            "rain_prob_max": 20,
            "sunrise": f"2026-12-{15 + d:02d}T06:34",
            "sunset": f"2026-12-{15 + d:02d}T18:08",
            "condition": "Partly cloudy",
            "icon": "cloud-sun",
        }
        for d in range(8)
    ],
}


class SkylixServiceTests(unittest.TestCase):
    def setUp(self) -> None:
        briefing_cache.clear()

    def test_trim_weather_context_caps_arrays(self) -> None:
        trimmed = trim_weather_context(SAMPLE_CONTEXT)
        self.assertEqual(len(trimmed["hourly"]), 24)
        self.assertEqual(len(trimmed["daily"]), 7)

    def test_dynamic_chips_react_to_thresholds(self) -> None:
        stormy_ctx = {
            "current": {"temperature_2m": 26.0, "wind_speed_10m": 32.0},
            "aqi": {"us_aqi": 130, "category": "Unhealthy for Sensitive Groups"},
            "hourly": [{"time": "2026-12-15T18:00", "rain_prob": 80}],
            "daily": [{"uv_max": 8.5, "rain_prob_max": 80}],
        }
        chips = generate_dynamic_chips(stormy_ctx)
        self.assertEqual(len(chips), 3)
        self.assertIn("When will the rain peak?", chips)
        self.assertIn("Safe UV hours for a run?", chips)
        self.assertIn("Is air quality safe for outdoor exercise?", chips)

    def test_briefing_fallback_and_cache(self) -> None:
        with patch.dict(os.environ, {"HF_TOKEN": ""}):
            with TestClient(app) as client:
                r1 = client.post(
                    "/api/skylix/briefing",
                    json={"city": "Kochi, India", "weather_context": SAMPLE_CONTEXT, "lat": 9.93, "lon": 76.27},
                )
                self.assertEqual(r1.status_code, 200)
                data = r1.json()
                self.assertEqual(data["assistant"], "Skylix")
                self.assertIn("Kochi, India", data["briefing"])
                self.assertEqual(len(data["suggested_prompts"]), 3)

                # Second call within same hour should hit briefing_cache
                with patch("services.skylix._deterministic_briefing", side_effect=AssertionError("Should use cache")):
                    r2 = client.post(
                        "/api/skylix/briefing",
                        json={"city": "Kochi, India", "weather_context": SAMPLE_CONTEXT, "lat": 9.93, "lon": 76.27},
                    )
                    self.assertEqual(r2.status_code, 200)
                    self.assertEqual(r2.json(), data)

    def test_chat_validation_history_truncation_and_fallback(self) -> None:
        history = [
            {"role": "user" if i % 2 == 0 else "assistant", "content": f"msg {i}"}
            for i in range(10)
        ]

        with patch.dict(os.environ, {"HF_TOKEN": ""}):
            with TestClient(app) as client:
                bad = client.post(
                    "/api/skylix/chat",
                    json={"city": "Kochi, India", "message": "   ", "weather_context": SAMPLE_CONTEXT},
                )
                self.assertEqual(bad.status_code, 422)

                ok = client.post(
                    "/api/skylix/chat",
                    json={
                        "city": "Kochi, India",
                        "message": "Is it good weather for a 6 PM outdoor run?",
                        "weather_context": SAMPLE_CONTEXT,
                        "history": history,
                    },
                )
                self.assertEqual(ok.status_code, 200)
                body = ok.json()
                self.assertTrue(body["fallback_used"])
                self.assertIn("Kochi, India", body["reply"])

                offtopic = client.post(
                    "/api/skylix/chat",
                    json={
                        "city": "Kochi, India",
                        "message": "Write a poem about quantum databases",
                        "weather_context": SAMPLE_CONTEXT,
                    },
                )
                self.assertEqual(offtopic.status_code, 200)
                self.assertIn("weather copilot", offtopic.json()["reply"].lower())

    def test_chat_llm_success_and_timeout_fallback(self) -> None:
        class DummyHFResponse:
            def raise_for_status(self) -> None:
                return None

            def json(self) -> dict:
                return {"choices": [{"message": {"content": "6 PM looks solid for a run in Kochi."}}]}

        history = [
            {"role": "user" if i % 2 == 0 else "assistant", "content": f"turn {i}"}
            for i in range(10)
        ]

        with patch.dict(os.environ, {"HF_TOKEN": "hf_test_token_123"}):
            with TestClient(app) as client:
                mock_post = AsyncMock(return_value=DummyHFResponse())
                with patch.object(app.state.http_client, "post", new=mock_post):
                    res = client.post(
                        "/api/skylix/chat",
                        json={
                            "city": "Kochi, India",
                            "message": "Can I run at 6 PM?",
                            "weather_context": SAMPLE_CONTEXT,
                            "history": history,
                        },
                    )
                    self.assertEqual(res.status_code, 200)
                    self.assertFalse(res.json()["fallback_used"])
                    self.assertEqual(res.json()["reply"], "6 PM looks solid for a run in Kochi.")
                    sent_messages = mock_post.call_args.kwargs["json"]["messages"]
                    # 1 system + 6 recent history + 1 current user message = 8
                    self.assertEqual(len(sent_messages), 8)
                    self.assertEqual(sent_messages[1]["content"], "turn 4")

                with patch.object(
                    app.state.http_client,
                    "post",
                    new=AsyncMock(side_effect=httpx.ReadTimeout("HF timeout")),
                ):
                    timeout_res = client.post(
                        "/api/skylix/chat",
                        json={
                            "city": "Kochi, India",
                            "message": "Will it rain later?",
                            "weather_context": SAMPLE_CONTEXT,
                        },
                    )
                    self.assertEqual(timeout_res.status_code, 200)
                    self.assertTrue(timeout_res.json()["fallback_used"])


if __name__ == "__main__":
    unittest.main()

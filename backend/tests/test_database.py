import os
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi.testclient import TestClient

from db.migrate import MIGRATION_FILE
from main import app
from models.sync import SyncStateResponse


class DatabaseSyncTests(unittest.TestCase):
    def test_migration_sql_contains_expected_tables(self) -> None:
        sql = MIGRATION_FILE.read_text(encoding="utf-8")
        self.assertIn("CREATE TABLE IF NOT EXISTS public.user_profiles", sql)
        self.assertIn("CREATE TABLE IF NOT EXISTS public.pinned_locations", sql)
        self.assertIn("CREATE TABLE IF NOT EXISTS public.skylix_messages", sql)

    def test_sync_endpoints_degrade_gracefully_without_database_url(self) -> None:
        client_id = str(uuid4())
        with patch("services.database.resolve_database_url", return_value=None):
            with TestClient(app) as client:
                health = client.get("/api/health")
                self.assertEqual(health.status_code, 200)
                self.assertFalse(health.json()["db_enabled"])

                state = client.get(f"/api/sync/{client_id}")
                self.assertEqual(state.status_code, 200)
                self.assertFalse(state.json()["db_enabled"])

                invalid = client.get("/api/sync/not-a-uuid")
                self.assertEqual(invalid.status_code, 422)

                prefs = client.put(
                    f"/api/sync/{client_id}/preferences",
                    json={"temp_unit": "F", "wind_unit": "mph"},
                )
                self.assertEqual(prefs.status_code, 200)
                self.assertTrue(prefs.json()["ok"])

    def test_sync_endpoints_delegate_to_database_service(self) -> None:
        client_id = str(uuid4())
        mock_state = SyncStateResponse(
            db_enabled=True,
            has_profile=True,
            temp_unit="F",
            wind_unit="mph",
        )
        with patch("main.get_sync_state", new=AsyncMock(return_value=mock_state)):
            with patch("main.upsert_preferences", new=AsyncMock()) as mock_prefs:
                with patch("main.replace_pinned_cities", new=AsyncMock()) as mock_pinned:
                    with patch("main.append_messages", new=AsyncMock()) as mock_msgs:
                        with patch("main.clear_messages", new=AsyncMock()) as mock_clear:
                            with TestClient(app) as client:
                                res = client.get(f"/api/sync/{client_id}")
                                self.assertEqual(res.status_code, 200)
                                self.assertTrue(res.json()["db_enabled"])
                                self.assertEqual(res.json()["temp_unit"], "F")

                                p_res = client.put(
                                    f"/api/sync/{client_id}/pinned",
                                    json={
                                        "cities": [
                                            {
                                                "id": 1269843,
                                                "name": "Kochi",
                                                "region": "Kerala",
                                                "country": "India",
                                                "latitude": 9.9312,
                                                "longitude": 76.2673,
                                                "timezone": "Asia/Kolkata",
                                            }
                                        ]
                                    },
                                )
                                self.assertEqual(p_res.status_code, 200)
                                mock_pinned.assert_awaited_once()

                                m_res = client.post(
                                    f"/api/sync/{client_id}/messages",
                                    json={
                                        "city_name": "Kochi, Kerala",
                                        "messages": [{"role": "user", "content": "Will it rain?"}],
                                    },
                                )
                                self.assertEqual(m_res.status_code, 200)
                                mock_msgs.assert_awaited_once()

                                d_res = client.delete(f"/api/sync/{client_id}/messages")
                                self.assertEqual(d_res.status_code, 200)
                                mock_clear.assert_awaited_once()

                                u_res = client.put(
                                    f"/api/sync/{client_id}/preferences",
                                    json={"temp_unit": "C", "wind_unit": "kmh"},
                                )
                                self.assertEqual(u_res.status_code, 200)
                                mock_prefs.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()

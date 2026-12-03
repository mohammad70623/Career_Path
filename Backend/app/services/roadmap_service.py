"""
Compatibility module delegating generate_role_roadmap to the seniority-aware,
live-job-grounded Skill Gap & Roadmap Engine in app.services.skill_gap_service.
"""

from app.services.skill_gap_service import generate_role_roadmap

__all__ = ["generate_role_roadmap"]

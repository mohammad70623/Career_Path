"""
Compatibility shim forwarding predict_career_paths to the Zero-API Custom ML recommender.
All OpenAI, LangChain, and Tavily dependencies have been removed.
"""

from app.schemas import CVProfile, CareerPredictResponse, JobFilters
from app.services.career_recommender import (
    detect_academic_standing,
    predict_career_paths,
)

__all__ = [
    "detect_academic_standing",
    "predict_career_paths",
]

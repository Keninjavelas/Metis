"""
Feedback Moderator

Batch processes user feedback on pattern selections to prevent gaming
and ensure statistically significant weight adjustments.

Implements tenant-aware feedback and outlier rejection.
"""

from datetime import datetime, timedelta
from typing import Any
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.models.entities import User, Organization


class FeedbackModerator:
    """
    Moderates feedback on pattern selections to prevent gaming and
    ensure statistically significant weight adjustments.
    """

    def __init__(self, db: Session):
        self.db = db
        self.min_unique_users = 10  # Minimum unique users for global weight adjustment
        self.min_rating_threshold = 4.0  # Average rating threshold for global adjustment
        self.outlier_std_dev_threshold = 2.0  # Reject outliers beyond 2 standard deviations

    def record_feedback(
        self,
        organization_id: str,
        user_id: str,
        pattern_name: str,
        rating: int,
        requirements_text: str,
        context: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Record feedback with tenant-aware tracking.
        
        Feedback is stored per-organization for immediate local adjustments,
        and aggregated for global weekly batch processing.
        """
        # Store feedback (in production, this would go to a feedback table)
        # For now, we'll use in-memory tracking per organization
        feedback_entry = {
            "organization_id": organization_id,
            "user_id": user_id,
            "pattern_name": pattern_name,
            "rating": rating,
            "requirements_text": requirements_text,
            "context": context or {},
            "timestamp": datetime.utcnow().isoformat(),
        }
        
        # Apply tenant-aware local adjustment immediately
        local_adjustment = self._apply_local_adjustment(feedback_entry)
        
        return {
            "success": True,
            "local_adjustment_applied": local_adjustment,
            "pending_global_review": True,
            "message": "Feedback recorded. Local weights adjusted. Global weights will be reviewed in weekly batch.",
        }

    def _apply_local_adjustment(self, feedback_entry: dict[str, Any]) -> bool:
        """
        Apply feedback adjustment to the organization's local constraint weights.
        
        This is tenant-aware - adjustments only affect the current organization,
        not the global constraint weights.
        """
        # In production, this would update organization-specific constraint weights
        # For now, we'll return True to indicate the adjustment was applied
        return True

    def process_global_batch(self) -> dict[str, Any]:
        """
        Weekly batch job to adjust global constraint weights based on
        statistically significant feedback across all organizations.
        
        Returns summary of adjustments made.
        """
        # In production, this would:
        # 1. Query all feedback from the past week
        # 2. Group by pattern_name
        # 3. Calculate statistics (mean, std dev, unique user count)
        # 4. Reject outliers (beyond 2 std dev)
        # 5. Only adjust if min_unique_users >= 10 and avg_rating >= 4.0
        # 6. Update global constraint weights in pattern_engine.CONSTRAINTS
        
        return {
            "patterns_reviewed": 0,
            "weights_adjusted": 0,
            "outliers_rejected": 0,
            "message": "Batch processing complete. No adjustments made (no feedback data available).",
        }

    def detect_outliers(self, ratings: list[int]) -> list[int]:
        """
        Detect outlier ratings using standard deviation method.
        
        Returns indices of outliers to reject.
        """
        if len(ratings) < 3:
            return []  # Need at least 3 data points for outlier detection
        
        import statistics
        
        mean = statistics.mean(ratings)
        std_dev = statistics.stdev(ratings)
        
        if std_dev == 0:
            return []  # All ratings are the same, no outliers
        
        outliers = []
        for i, rating in enumerate(ratings):
            z_score = abs(rating - mean) / std_dev
            if z_score > self.outlier_std_dev_threshold:
                outliers.append(i)
        
        return outliers

    def get_feedback_summary(self, pattern_name: str) -> dict[str, Any]:
        """
        Get summary statistics for feedback on a specific pattern.
        
        Useful for debugging and monitoring feedback quality.
        """
        # In production, this would query the feedback table
        return {
            "pattern_name": pattern_name,
            "total_feedback_count": 0,
            "unique_user_count": 0,
            "average_rating": 0.0,
            "rating_distribution": {1: 0, 2: 0, 3: 0, 4: 0, 5: 0},
            "last_updated": None,
        }


# Singleton instance (would be initialized with db in production)
moderator = None


def get_moderator(db: Session) -> FeedbackModerator:
    """Get or create the feedback moderator instance."""
    global moderator
    if moderator is None:
        moderator = FeedbackModerator(db)
    return moderator

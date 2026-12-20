-- Keep legacy audit entries intact. Only one new root and one successor per revision.
CREATE UNIQUE INDEX IF NOT EXISTS policy_feedback_revision_unique
ON audit_logs (user_id, (details->>'policyId'), (COALESCE(details->>'previousId','initial')))
WHERE action='CATEGORY_POLICY_FEEDBACK' AND (details ? 'initialFeedback' OR details ? 'previousId');

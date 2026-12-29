// Single source for the screen and PDF. Missing scores must not become zero.
export function messageReport(result) {
  const contextual=result.detection_type==="contextual";
  const value=contextual?result.risk_score:result.ml_scam_score;
  const valid=Number.isFinite(value)&&value>=0&&value<=100;
  return {
    label:contextual?"AI risk score":"Local ML score",
    score:valid?Number(value.toFixed(2)):null,
    note:contextual?"Estimated risk severity. This percentage is not a verified probability of fraud.":
      "Local classifier output only. It can miss scams and does not establish safety.",
    title:result.detection_type==="local_fallback"&&result.verdict==="MEDIUM_RISK"?"Verification needed":
      ({HIGH_RISK:"High Risk",MEDIUM_RISK:"Medium Risk",LOW_RISK:"Low Risk"})[result.verdict]||"Uncertain",
    why:result.explanation,
    signs:result.indicators||[],
    action:result.next_step||"Verify the sender through an independently sourced contact before acting.",
  };
}

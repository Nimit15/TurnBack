@id("forbid-do-not-cross")
forbid (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "DO_NOT_CROSS"
};

@id("forbid-2wd-on-4x4-pass")
forbid (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "4X4_ONLY" &&
  principal.vehicle != "AWD_4X4"
};

@id("permit-safe-crossing")
permit (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "GO" ||
  resource.verdict == "CAUTION" ||
  (resource.verdict == "4X4_ONLY" && principal.vehicle == "AWD_4X4")
};

@id("permit-safe-alternative")
permit (
  principal,
  action == Action::"recommend_safe_alternative",
  resource
) when {
  resource.alternativeVerdict == "GO" ||
  resource.alternativeVerdict == "CAUTION"
};

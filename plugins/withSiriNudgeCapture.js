const fs = require("fs");
const path = require("path");
const { IOSConfig, withXcodeProject } = require("@expo/config-plugins");

const { renderAddNudgeIntentSwift } = require("./siriNudgeCaptureSwift.cjs");

const FILENAME = "AddNudgeIntent.swift";

function projectAlreadyHasIntent(project) {
  const section = project.pbxFileReferenceSection();
  return Object.values(section).some((entry) => {
    if (!entry || typeof entry !== "object") {
      return false;
    }
    return String(entry.path || entry.name || "").includes(FILENAME);
  });
}

/** Compile one App Intent into the iOS app target. No extra npm dependency. */
function withSiriNudgeCapture(config) {
  return withXcodeProject(config, (config) => {
    const projectName = config.modRequest.projectName;
    const scheme = config.scheme;
    const projectRoot = config.modRequest.platformProjectRoot;
    const destination = path.join(projectRoot, projectName, FILENAME);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, renderAddNudgeIntentSwift(scheme));

    if (!projectAlreadyHasIntent(config.modResults)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: path.posix.join(projectName, FILENAME),
        groupName: projectName,
        project: config.modResults
      });
    }
    return config;
  });
}

module.exports = withSiriNudgeCapture;

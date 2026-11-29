const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Leave memory available for Gradle and the Android native compiler.
config.maxWorkers = 2;

module.exports = config;

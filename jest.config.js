module.exports = {
  preset: "@react-native/jest-preset",
  testMatch: ["<rootDir>/src/**/*.test.ts"],
  transform: { "^.+\\.(js|ts|tsx)$": "babel-jest" },
};

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      [
        'babel-preset-expo',
        {
          jsxImportSource: 'nativewind',
          // nativewind/babel already appends react-native-reanimated/plugin (→ worklets plugin, last).
          // Disable babel-preset-expo's auto-added copy so the worklets transform runs exactly once.
          worklets: false,
          reanimated: false,
        },
      ],
      'nativewind/babel',
    ],
  };
};

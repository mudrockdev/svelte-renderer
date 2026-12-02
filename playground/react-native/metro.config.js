// @ts-check
const { getDefaultConfig } = require('expo/metro-config');
const { withSvelte } = require('@mudrock/svelte-renderer/metro');

module.exports = withSvelte(getDefaultConfig(__dirname));

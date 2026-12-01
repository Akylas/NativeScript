const webpack = require("@akylas/nativescript-webpack");

const CircularDependencyPlugin = require('circular-dependency-plugin');

module.exports = (env) => {
	webpack.useConfig('typescript');
	webpack.init(env);

	webpack.Utils.addCopyRule('ui/web-view/*.html');

	webpack.chainWebpack(config => {
		config.plugin('DefinePlugin').tap(args => {
			Object.assign(args[0], {
				__CI__: !!process.env.CI,
			})

			return args
		  })

			config.plugin('CircularDependencyPlugin').use(CircularDependencyPlugin, [
				{
					// exclude detection of files based on a RegExp
					// exclude: /a\.js|node_modules/,
					// include specific files based on a RegExp
					// include: /application/,
					// add errors to webpack instead of warnings
					// failOnError: true,
					// allow import cycles that include an asyncronous import,
					// e.g. via import(/* webpackMode: "weak" */ './file.js')
					// allowAsyncCycles: false,
					// set the current working directory for displaying module paths
					// cwd: process.cwd(),
				}
			])
	})

	const config = webpack.resolveConfig();
	Object.assign(config.resolve.alias, {
		'@nativescript/core': '@akylas/nativescript'
	})
	// the fork's core uses bare imports relative to its root (eg 'application/helpers-common')
	config.resolve.modules = [require('path').resolve(__dirname, 'node_modules/@akylas/nativescript'), ...(config.resolve.modules || []), 'node_modules']
	// ESM bundle evaluation order: view-base -> style-scope -> application -> content-view -> core/view is circular, start from content-view
	config.entry.bundle = ['@nativescript/core/ui/content-view', ...[].concat(config.entry.bundle)]
	config.resolve.fallback = Object.assign(config.resolve.fallback || {}, { url: false })
	return config;
};



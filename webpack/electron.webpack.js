const path = require('path')
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const rootPath = path.resolve(__dirname, '..')

module.exports = {
	resolve: {
		extensions: ['.tsx', '.ts', '.js']
	},
	devtool: 'source-map',
	// El proceso principal y el preload, que expone la API de la partida guardada al renderer (ALM-2).
	entry: {
		main: path.resolve(rootPath, 'electron', 'main.ts'),
		preload: path.resolve(rootPath, 'electron', 'preload.ts'),
	},
	target: 'electron-main',
	module: {
		rules: [
			{
				test: /\.(js|ts|tsx)$/,
				exclude: /node_modules/,
				use: {
					loader: 'babel-loader'
				}
			},
			{
				test: /\.css$/i,
				use: [
					MiniCssExtractPlugin.loader,
					'css-loader'
				],
			}
		]
	},
	node: {
		__dirname: false
	},
	output: {
		path: path.resolve(rootPath, 'dist'),
		filename: '[name].js'
	},
	plugins: [
		new MiniCssExtractPlugin({
			filename: "[name].css"
		}),
	]
}

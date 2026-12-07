const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

const rootPath = path.resolve(__dirname, '..')

module.exports = {
	resolve: {
		extensions: ['.ts', '.tsx', '.js', '.jsx'],
		mainFields: ['main', 'module', 'browser']
	},
	entry: path.resolve(rootPath, 'src', 'App.tsx'),
	// 'web' y no 'electron-renderer': el renderer corre sin Node (nodeIntegration: false), así que si algo
	// necesita un módulo de Node tiene que fallar al compilar y no al abrir la ventana.
	target: 'web',
	devtool: 'source-map',
	module: {
		rules: [
			{
				test: /\.(js|ts|tsx)$/,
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
	devServer: {
		static: path.join(rootPath, 'dist/renderer'),
		historyApiFallback: true,
		compress: true,
		hot: true,
		host: '0.0.0.0',
		port: 4000,
		devMiddleware: {
			publicPath: '/'
		}
	},
	output: {
		path: path.resolve(rootPath, 'dist/renderer'),
		filename: 'js/[name].js',
		publicPath: './'
	},
	plugins: [
		new HtmlWebpackPlugin(),
		new MiniCssExtractPlugin({
			filename: "[name].css"
		})
	]
}

const path = require('path');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');

module.exports = (_env, argv = {}) => {
  const isProduction = argv.mode === 'production';

  return {
    entry: {
      main: './src/scripts/main.js'
    },
    output: {
      path: path.resolve(__dirname, '_site/assets'),
      filename: isProduction ? '[name].[contenthash].js' : '[name].js',
      clean: false
    },
    plugins: [new MiniCssExtractPlugin()],
    module: {
      rules: [
        {
          test: /\.css$/,
          exclude: /node_modules/,
          use: [MiniCssExtractPlugin.loader, 'css-loader', 'postcss-loader']
        }
      ]
    }
  };
};

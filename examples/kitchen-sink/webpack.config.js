const webpack = require('@nativescript/webpack');
const { IgnorePlugin } = require('webpack');

module.exports = (env) => {
    webpack.init(env);
    webpack.chainWebpack((config) => {
        config.plugin('IgnoreDesktopFiles').use(IgnorePlugin, [{ resourceRegExp: /\.desktop(\.\w+)?$/ }]);
    });
    return webpack.resolveConfig();
};

const webpack = require('@nativescript/webpack');

module.exports = (env) => {
    webpack.init(env);
    webpack.Utils.addCopyRule('images/**');
    return webpack.resolveConfig();
};

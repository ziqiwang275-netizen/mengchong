// Loaded only from the isolated Web Mobile build copy made by resume_web.cjs.
exports.load = () => {
    const { app } = require('electron');
    if (process.platform !== 'darwin' || app.getVersion() !== '3.8.8' || !process.argv.includes('--build')) return;

    // Creator 3.8.8 can fall through from app.exit() into interactive startup.
    // Wait for the actual quit event so normal build windows and exit codes are untouched.
    app.once('quit', () => {
        const startup = Editor.Startup?.__protected__;
        if (typeof startup?.window !== 'function') return;
        startup.window = () => {
            process.stdout.write('[cozy-mac-build-exit] Skipped editor window restoration after quit\n');
            // Do not resume the interactive startup chain. An unsettled Promise owns
            // no event-loop handle, so Electron can finish its normal shutdown.
            return new Promise(() => {});
        };
    });
};

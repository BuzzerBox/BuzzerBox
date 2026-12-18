// Karma configuration file, see link for more information
// https://karma-runner.github.io/1.0/config/configuration-file.html

// Angular discovers spec files asynchronously. Jasmine assigns IDs in registration
// order and uses those IDs to shuffle tests, so a seed needs stable entry order.
function sortSpecEntries(config) {
  config.buildWebpack.compiler.hooks.finishMake.tap('SortSpecEntries', compilation => {
    const entries = compilation.entries.get('main').dependencies;
    const isSpec = entry => entry.request.endsWith('.spec.ts');
    const specs = entries.filter(isSpec).sort((a, b) => a.request.localeCompare(b.request, 'en'));
    let index = 0;
    for (const [position, entry] of entries.entries()) {
      if (isSpec(entry)) {
        entries[position] = specs[index++];
      }
    }
  });
}

// karma-jasmine supplies the actual order, including seeds generated in the browser.
function JasmineSeedReporter() {
  this.onBrowserComplete = function (browser, result) {
    if (result?.order?.seed) {
      console.info(`Jasmine execution seed: ${result.order.seed}`);
    }
  };
}

module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine', 'sort-spec-entries', '@angular-devkit/build-angular'],
    plugins: [
      require('karma-jasmine'),
      {'framework:sort-spec-entries': ['factory', sortSpecEntries]},
      {'reporter:jasmine-seed': ['type', JasmineSeedReporter]},
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
      require('@angular-devkit/build-angular/plugins/karma')
    ],
    client: {
      jasmine: {
        random: true,
        // Keep leading zeros when replaying a seed from the test output.
        seed: process.env.JASMINE_SEED || undefined
      },
      clearContext: false // leave Jasmine Spec Runner output visible in browser
    },
    jasmineHtmlReporter: {
      suppressAll: true // removes the duplicated traces
    },
    coverageReporter: {
      dir: require('path').join(__dirname, './coverage/client'),
      subdir: '.',
      reporters: [
        { type: 'html' },
        { type: 'text-summary' }
      ]
    },
    reporters: ['progress', 'kjhtml', 'jasmine-seed'],
    port: 9876,
    colors: true,
    logLevel: config.LOG_INFO,
    autoWatch: false,
    browsers: ['Chrome'],
    singleRun: false,
    restartOnFileChange: true
  });
};

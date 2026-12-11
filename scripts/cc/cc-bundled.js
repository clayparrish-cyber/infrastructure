#!/usr/bin/env npx tsx
/**
 * cc-bundled.js — auto-generated from scripts/cc/cc.ts by
 * scripts/cc/build-bundle.mjs. Do NOT edit by hand. Rebuild via:
 *   npm run build:cc
 * Runtime: node >= 20. Requires COMMAND_CENTER_API_KEY in env OR
 * a readable secret file at /run/secrets/cc-api-key (managed-agents
 * session fallback).
 */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../infrastructure/node_modules/commander/lib/error.js
var require_error = __commonJS({
  "../infrastructure/node_modules/commander/lib/error.js"(exports2) {
    var CommanderError2 = class extends Error {
      static {
        __name(this, "CommanderError");
      }
      /**
       * Constructs the CommanderError class
       * @param {number} exitCode suggested exit code which could be used with process.exit
       * @param {string} code an id string representing the error
       * @param {string} message human-readable description of the error
       */
      constructor(exitCode, code, message) {
        super(message);
        Error.captureStackTrace(this, this.constructor);
        this.name = this.constructor.name;
        this.code = code;
        this.exitCode = exitCode;
        this.nestedError = void 0;
      }
    };
    var InvalidArgumentError2 = class extends CommanderError2 {
      static {
        __name(this, "InvalidArgumentError");
      }
      /**
       * Constructs the InvalidArgumentError class
       * @param {string} [message] explanation of why argument is invalid
       */
      constructor(message) {
        super(1, "commander.invalidArgument", message);
        Error.captureStackTrace(this, this.constructor);
        this.name = this.constructor.name;
      }
    };
    exports2.CommanderError = CommanderError2;
    exports2.InvalidArgumentError = InvalidArgumentError2;
  }
});

// ../infrastructure/node_modules/commander/lib/argument.js
var require_argument = __commonJS({
  "../infrastructure/node_modules/commander/lib/argument.js"(exports2) {
    var { InvalidArgumentError: InvalidArgumentError2 } = require_error();
    var Argument2 = class {
      static {
        __name(this, "Argument");
      }
      /**
       * Initialize a new command argument with the given name and description.
       * The default is that the argument is required, and you can explicitly
       * indicate this with <> around the name. Put [] around the name for an optional argument.
       *
       * @param {string} name
       * @param {string} [description]
       */
      constructor(name, description) {
        this.description = description || "";
        this.variadic = false;
        this.parseArg = void 0;
        this.defaultValue = void 0;
        this.defaultValueDescription = void 0;
        this.argChoices = void 0;
        switch (name[0]) {
          case "<":
            this.required = true;
            this._name = name.slice(1, -1);
            break;
          case "[":
            this.required = false;
            this._name = name.slice(1, -1);
            break;
          default:
            this.required = true;
            this._name = name;
            break;
        }
        if (this._name.endsWith("...")) {
          this.variadic = true;
          this._name = this._name.slice(0, -3);
        }
      }
      /**
       * Return argument name.
       *
       * @return {string}
       */
      name() {
        return this._name;
      }
      /**
       * @package
       */
      _collectValue(value, previous) {
        if (previous === this.defaultValue || !Array.isArray(previous)) {
          return [value];
        }
        previous.push(value);
        return previous;
      }
      /**
       * Set the default value, and optionally supply the description to be displayed in the help.
       *
       * @param {*} value
       * @param {string} [description]
       * @return {Argument}
       */
      default(value, description) {
        this.defaultValue = value;
        this.defaultValueDescription = description;
        return this;
      }
      /**
       * Set the custom handler for processing CLI command arguments into argument values.
       *
       * @param {Function} [fn]
       * @return {Argument}
       */
      argParser(fn) {
        this.parseArg = fn;
        return this;
      }
      /**
       * Only allow argument value to be one of choices.
       *
       * @param {string[]} values
       * @return {Argument}
       */
      choices(values) {
        this.argChoices = values.slice();
        this.parseArg = (arg, previous) => {
          if (!this.argChoices.includes(arg)) {
            throw new InvalidArgumentError2(
              `Allowed choices are ${this.argChoices.join(", ")}.`
            );
          }
          if (this.variadic) {
            return this._collectValue(arg, previous);
          }
          return arg;
        };
        return this;
      }
      /**
       * Make argument required.
       *
       * @returns {Argument}
       */
      argRequired() {
        this.required = true;
        return this;
      }
      /**
       * Make argument optional.
       *
       * @returns {Argument}
       */
      argOptional() {
        this.required = false;
        return this;
      }
    };
    function humanReadableArgName(arg) {
      const nameOutput = arg.name() + (arg.variadic === true ? "..." : "");
      return arg.required ? "<" + nameOutput + ">" : "[" + nameOutput + "]";
    }
    __name(humanReadableArgName, "humanReadableArgName");
    exports2.Argument = Argument2;
    exports2.humanReadableArgName = humanReadableArgName;
  }
});

// ../infrastructure/node_modules/commander/lib/help.js
var require_help = __commonJS({
  "../infrastructure/node_modules/commander/lib/help.js"(exports2) {
    var { humanReadableArgName } = require_argument();
    var Help2 = class {
      static {
        __name(this, "Help");
      }
      constructor() {
        this.helpWidth = void 0;
        this.minWidthToWrap = 40;
        this.sortSubcommands = false;
        this.sortOptions = false;
        this.showGlobalOptions = false;
      }
      /**
       * prepareContext is called by Commander after applying overrides from `Command.configureHelp()`
       * and just before calling `formatHelp()`.
       *
       * Commander just uses the helpWidth and the rest is provided for optional use by more complex subclasses.
       *
       * @param {{ error?: boolean, helpWidth?: number, outputHasColors?: boolean }} contextOptions
       */
      prepareContext(contextOptions) {
        this.helpWidth = this.helpWidth ?? contextOptions.helpWidth ?? 80;
      }
      /**
       * Get an array of the visible subcommands. Includes a placeholder for the implicit help command, if there is one.
       *
       * @param {Command} cmd
       * @returns {Command[]}
       */
      visibleCommands(cmd) {
        const visibleCommands = cmd.commands.filter((cmd2) => !cmd2._hidden);
        const helpCommand = cmd._getHelpCommand();
        if (helpCommand && !helpCommand._hidden) {
          visibleCommands.push(helpCommand);
        }
        if (this.sortSubcommands) {
          visibleCommands.sort((a, b) => {
            return a.name().localeCompare(b.name());
          });
        }
        return visibleCommands;
      }
      /**
       * Compare options for sort.
       *
       * @param {Option} a
       * @param {Option} b
       * @returns {number}
       */
      compareOptions(a, b) {
        const getSortKey = /* @__PURE__ */ __name((option) => {
          return option.short ? option.short.replace(/^-/, "") : option.long.replace(/^--/, "");
        }, "getSortKey");
        return getSortKey(a).localeCompare(getSortKey(b));
      }
      /**
       * Get an array of the visible options. Includes a placeholder for the implicit help option, if there is one.
       *
       * @param {Command} cmd
       * @returns {Option[]}
       */
      visibleOptions(cmd) {
        const visibleOptions = cmd.options.filter((option) => !option.hidden);
        const helpOption = cmd._getHelpOption();
        if (helpOption && !helpOption.hidden) {
          const removeShort = helpOption.short && cmd._findOption(helpOption.short);
          const removeLong = helpOption.long && cmd._findOption(helpOption.long);
          if (!removeShort && !removeLong) {
            visibleOptions.push(helpOption);
          } else if (helpOption.long && !removeLong) {
            visibleOptions.push(
              cmd.createOption(helpOption.long, helpOption.description)
            );
          } else if (helpOption.short && !removeShort) {
            visibleOptions.push(
              cmd.createOption(helpOption.short, helpOption.description)
            );
          }
        }
        if (this.sortOptions) {
          visibleOptions.sort(this.compareOptions);
        }
        return visibleOptions;
      }
      /**
       * Get an array of the visible global options. (Not including help.)
       *
       * @param {Command} cmd
       * @returns {Option[]}
       */
      visibleGlobalOptions(cmd) {
        if (!this.showGlobalOptions) return [];
        const globalOptions = [];
        for (let ancestorCmd = cmd.parent; ancestorCmd; ancestorCmd = ancestorCmd.parent) {
          const visibleOptions = ancestorCmd.options.filter(
            (option) => !option.hidden
          );
          globalOptions.push(...visibleOptions);
        }
        if (this.sortOptions) {
          globalOptions.sort(this.compareOptions);
        }
        return globalOptions;
      }
      /**
       * Get an array of the arguments if any have a description.
       *
       * @param {Command} cmd
       * @returns {Argument[]}
       */
      visibleArguments(cmd) {
        if (cmd._argsDescription) {
          cmd.registeredArguments.forEach((argument) => {
            argument.description = argument.description || cmd._argsDescription[argument.name()] || "";
          });
        }
        if (cmd.registeredArguments.find((argument) => argument.description)) {
          return cmd.registeredArguments;
        }
        return [];
      }
      /**
       * Get the command term to show in the list of subcommands.
       *
       * @param {Command} cmd
       * @returns {string}
       */
      subcommandTerm(cmd) {
        const args = cmd.registeredArguments.map((arg) => humanReadableArgName(arg)).join(" ");
        return cmd._name + (cmd._aliases[0] ? "|" + cmd._aliases[0] : "") + (cmd.options.length ? " [options]" : "") + // simplistic check for non-help option
        (args ? " " + args : "");
      }
      /**
       * Get the option term to show in the list of options.
       *
       * @param {Option} option
       * @returns {string}
       */
      optionTerm(option) {
        return option.flags;
      }
      /**
       * Get the argument term to show in the list of arguments.
       *
       * @param {Argument} argument
       * @returns {string}
       */
      argumentTerm(argument) {
        return argument.name();
      }
      /**
       * Get the longest command term length.
       *
       * @param {Command} cmd
       * @param {Help} helper
       * @returns {number}
       */
      longestSubcommandTermLength(cmd, helper) {
        return helper.visibleCommands(cmd).reduce((max, command) => {
          return Math.max(
            max,
            this.displayWidth(
              helper.styleSubcommandTerm(helper.subcommandTerm(command))
            )
          );
        }, 0);
      }
      /**
       * Get the longest option term length.
       *
       * @param {Command} cmd
       * @param {Help} helper
       * @returns {number}
       */
      longestOptionTermLength(cmd, helper) {
        return helper.visibleOptions(cmd).reduce((max, option) => {
          return Math.max(
            max,
            this.displayWidth(helper.styleOptionTerm(helper.optionTerm(option)))
          );
        }, 0);
      }
      /**
       * Get the longest global option term length.
       *
       * @param {Command} cmd
       * @param {Help} helper
       * @returns {number}
       */
      longestGlobalOptionTermLength(cmd, helper) {
        return helper.visibleGlobalOptions(cmd).reduce((max, option) => {
          return Math.max(
            max,
            this.displayWidth(helper.styleOptionTerm(helper.optionTerm(option)))
          );
        }, 0);
      }
      /**
       * Get the longest argument term length.
       *
       * @param {Command} cmd
       * @param {Help} helper
       * @returns {number}
       */
      longestArgumentTermLength(cmd, helper) {
        return helper.visibleArguments(cmd).reduce((max, argument) => {
          return Math.max(
            max,
            this.displayWidth(
              helper.styleArgumentTerm(helper.argumentTerm(argument))
            )
          );
        }, 0);
      }
      /**
       * Get the command usage to be displayed at the top of the built-in help.
       *
       * @param {Command} cmd
       * @returns {string}
       */
      commandUsage(cmd) {
        let cmdName = cmd._name;
        if (cmd._aliases[0]) {
          cmdName = cmdName + "|" + cmd._aliases[0];
        }
        let ancestorCmdNames = "";
        for (let ancestorCmd = cmd.parent; ancestorCmd; ancestorCmd = ancestorCmd.parent) {
          ancestorCmdNames = ancestorCmd.name() + " " + ancestorCmdNames;
        }
        return ancestorCmdNames + cmdName + " " + cmd.usage();
      }
      /**
       * Get the description for the command.
       *
       * @param {Command} cmd
       * @returns {string}
       */
      commandDescription(cmd) {
        return cmd.description();
      }
      /**
       * Get the subcommand summary to show in the list of subcommands.
       * (Fallback to description for backwards compatibility.)
       *
       * @param {Command} cmd
       * @returns {string}
       */
      subcommandDescription(cmd) {
        return cmd.summary() || cmd.description();
      }
      /**
       * Get the option description to show in the list of options.
       *
       * @param {Option} option
       * @return {string}
       */
      optionDescription(option) {
        const extraInfo = [];
        if (option.argChoices) {
          extraInfo.push(
            // use stringify to match the display of the default value
            `choices: ${option.argChoices.map((choice) => JSON.stringify(choice)).join(", ")}`
          );
        }
        if (option.defaultValue !== void 0) {
          const showDefault = option.required || option.optional || option.isBoolean() && typeof option.defaultValue === "boolean";
          if (showDefault) {
            extraInfo.push(
              `default: ${option.defaultValueDescription || JSON.stringify(option.defaultValue)}`
            );
          }
        }
        if (option.presetArg !== void 0 && option.optional) {
          extraInfo.push(`preset: ${JSON.stringify(option.presetArg)}`);
        }
        if (option.envVar !== void 0) {
          extraInfo.push(`env: ${option.envVar}`);
        }
        if (extraInfo.length > 0) {
          const extraDescription = `(${extraInfo.join(", ")})`;
          if (option.description) {
            return `${option.description} ${extraDescription}`;
          }
          return extraDescription;
        }
        return option.description;
      }
      /**
       * Get the argument description to show in the list of arguments.
       *
       * @param {Argument} argument
       * @return {string}
       */
      argumentDescription(argument) {
        const extraInfo = [];
        if (argument.argChoices) {
          extraInfo.push(
            // use stringify to match the display of the default value
            `choices: ${argument.argChoices.map((choice) => JSON.stringify(choice)).join(", ")}`
          );
        }
        if (argument.defaultValue !== void 0) {
          extraInfo.push(
            `default: ${argument.defaultValueDescription || JSON.stringify(argument.defaultValue)}`
          );
        }
        if (extraInfo.length > 0) {
          const extraDescription = `(${extraInfo.join(", ")})`;
          if (argument.description) {
            return `${argument.description} ${extraDescription}`;
          }
          return extraDescription;
        }
        return argument.description;
      }
      /**
       * Format a list of items, given a heading and an array of formatted items.
       *
       * @param {string} heading
       * @param {string[]} items
       * @param {Help} helper
       * @returns string[]
       */
      formatItemList(heading, items, helper) {
        if (items.length === 0) return [];
        return [helper.styleTitle(heading), ...items, ""];
      }
      /**
       * Group items by their help group heading.
       *
       * @param {Command[] | Option[]} unsortedItems
       * @param {Command[] | Option[]} visibleItems
       * @param {Function} getGroup
       * @returns {Map<string, Command[] | Option[]>}
       */
      groupItems(unsortedItems, visibleItems, getGroup) {
        const result = /* @__PURE__ */ new Map();
        unsortedItems.forEach((item) => {
          const group = getGroup(item);
          if (!result.has(group)) result.set(group, []);
        });
        visibleItems.forEach((item) => {
          const group = getGroup(item);
          if (!result.has(group)) {
            result.set(group, []);
          }
          result.get(group).push(item);
        });
        return result;
      }
      /**
       * Generate the built-in help text.
       *
       * @param {Command} cmd
       * @param {Help} helper
       * @returns {string}
       */
      formatHelp(cmd, helper) {
        const termWidth = helper.padWidth(cmd, helper);
        const helpWidth = helper.helpWidth ?? 80;
        function callFormatItem(term, description) {
          return helper.formatItem(term, termWidth, description, helper);
        }
        __name(callFormatItem, "callFormatItem");
        let output = [
          `${helper.styleTitle("Usage:")} ${helper.styleUsage(helper.commandUsage(cmd))}`,
          ""
        ];
        const commandDescription = helper.commandDescription(cmd);
        if (commandDescription.length > 0) {
          output = output.concat([
            helper.boxWrap(
              helper.styleCommandDescription(commandDescription),
              helpWidth
            ),
            ""
          ]);
        }
        const argumentList = helper.visibleArguments(cmd).map((argument) => {
          return callFormatItem(
            helper.styleArgumentTerm(helper.argumentTerm(argument)),
            helper.styleArgumentDescription(helper.argumentDescription(argument))
          );
        });
        output = output.concat(
          this.formatItemList("Arguments:", argumentList, helper)
        );
        const optionGroups = this.groupItems(
          cmd.options,
          helper.visibleOptions(cmd),
          (option) => option.helpGroupHeading ?? "Options:"
        );
        optionGroups.forEach((options, group) => {
          const optionList = options.map((option) => {
            return callFormatItem(
              helper.styleOptionTerm(helper.optionTerm(option)),
              helper.styleOptionDescription(helper.optionDescription(option))
            );
          });
          output = output.concat(this.formatItemList(group, optionList, helper));
        });
        if (helper.showGlobalOptions) {
          const globalOptionList = helper.visibleGlobalOptions(cmd).map((option) => {
            return callFormatItem(
              helper.styleOptionTerm(helper.optionTerm(option)),
              helper.styleOptionDescription(helper.optionDescription(option))
            );
          });
          output = output.concat(
            this.formatItemList("Global Options:", globalOptionList, helper)
          );
        }
        const commandGroups = this.groupItems(
          cmd.commands,
          helper.visibleCommands(cmd),
          (sub) => sub.helpGroup() || "Commands:"
        );
        commandGroups.forEach((commands, group) => {
          const commandList = commands.map((sub) => {
            return callFormatItem(
              helper.styleSubcommandTerm(helper.subcommandTerm(sub)),
              helper.styleSubcommandDescription(helper.subcommandDescription(sub))
            );
          });
          output = output.concat(this.formatItemList(group, commandList, helper));
        });
        return output.join("\n");
      }
      /**
       * Return display width of string, ignoring ANSI escape sequences. Used in padding and wrapping calculations.
       *
       * @param {string} str
       * @returns {number}
       */
      displayWidth(str) {
        return stripColor(str).length;
      }
      /**
       * Style the title for displaying in the help. Called with 'Usage:', 'Options:', etc.
       *
       * @param {string} str
       * @returns {string}
       */
      styleTitle(str) {
        return str;
      }
      styleUsage(str) {
        return str.split(" ").map((word) => {
          if (word === "[options]") return this.styleOptionText(word);
          if (word === "[command]") return this.styleSubcommandText(word);
          if (word[0] === "[" || word[0] === "<")
            return this.styleArgumentText(word);
          return this.styleCommandText(word);
        }).join(" ");
      }
      styleCommandDescription(str) {
        return this.styleDescriptionText(str);
      }
      styleOptionDescription(str) {
        return this.styleDescriptionText(str);
      }
      styleSubcommandDescription(str) {
        return this.styleDescriptionText(str);
      }
      styleArgumentDescription(str) {
        return this.styleDescriptionText(str);
      }
      styleDescriptionText(str) {
        return str;
      }
      styleOptionTerm(str) {
        return this.styleOptionText(str);
      }
      styleSubcommandTerm(str) {
        return str.split(" ").map((word) => {
          if (word === "[options]") return this.styleOptionText(word);
          if (word[0] === "[" || word[0] === "<")
            return this.styleArgumentText(word);
          return this.styleSubcommandText(word);
        }).join(" ");
      }
      styleArgumentTerm(str) {
        return this.styleArgumentText(str);
      }
      styleOptionText(str) {
        return str;
      }
      styleArgumentText(str) {
        return str;
      }
      styleSubcommandText(str) {
        return str;
      }
      styleCommandText(str) {
        return str;
      }
      /**
       * Calculate the pad width from the maximum term length.
       *
       * @param {Command} cmd
       * @param {Help} helper
       * @returns {number}
       */
      padWidth(cmd, helper) {
        return Math.max(
          helper.longestOptionTermLength(cmd, helper),
          helper.longestGlobalOptionTermLength(cmd, helper),
          helper.longestSubcommandTermLength(cmd, helper),
          helper.longestArgumentTermLength(cmd, helper)
        );
      }
      /**
       * Detect manually wrapped and indented strings by checking for line break followed by whitespace.
       *
       * @param {string} str
       * @returns {boolean}
       */
      preformatted(str) {
        return /\n[^\S\r\n]/.test(str);
      }
      /**
       * Format the "item", which consists of a term and description. Pad the term and wrap the description, indenting the following lines.
       *
       * So "TTT", 5, "DDD DDDD DD DDD" might be formatted for this.helpWidth=17 like so:
       *   TTT  DDD DDDD
       *        DD DDD
       *
       * @param {string} term
       * @param {number} termWidth
       * @param {string} description
       * @param {Help} helper
       * @returns {string}
       */
      formatItem(term, termWidth, description, helper) {
        const itemIndent = 2;
        const itemIndentStr = " ".repeat(itemIndent);
        if (!description) return itemIndentStr + term;
        const paddedTerm = term.padEnd(
          termWidth + term.length - helper.displayWidth(term)
        );
        const spacerWidth = 2;
        const helpWidth = this.helpWidth ?? 80;
        const remainingWidth = helpWidth - termWidth - spacerWidth - itemIndent;
        let formattedDescription;
        if (remainingWidth < this.minWidthToWrap || helper.preformatted(description)) {
          formattedDescription = description;
        } else {
          const wrappedDescription = helper.boxWrap(description, remainingWidth);
          formattedDescription = wrappedDescription.replace(
            /\n/g,
            "\n" + " ".repeat(termWidth + spacerWidth)
          );
        }
        return itemIndentStr + paddedTerm + " ".repeat(spacerWidth) + formattedDescription.replace(/\n/g, `
${itemIndentStr}`);
      }
      /**
       * Wrap a string at whitespace, preserving existing line breaks.
       * Wrapping is skipped if the width is less than `minWidthToWrap`.
       *
       * @param {string} str
       * @param {number} width
       * @returns {string}
       */
      boxWrap(str, width) {
        if (width < this.minWidthToWrap) return str;
        const rawLines = str.split(/\r\n|\n/);
        const chunkPattern = /[\s]*[^\s]+/g;
        const wrappedLines = [];
        rawLines.forEach((line) => {
          const chunks = line.match(chunkPattern);
          if (chunks === null) {
            wrappedLines.push("");
            return;
          }
          let sumChunks = [chunks.shift()];
          let sumWidth = this.displayWidth(sumChunks[0]);
          chunks.forEach((chunk) => {
            const visibleWidth = this.displayWidth(chunk);
            if (sumWidth + visibleWidth <= width) {
              sumChunks.push(chunk);
              sumWidth += visibleWidth;
              return;
            }
            wrappedLines.push(sumChunks.join(""));
            const nextChunk = chunk.trimStart();
            sumChunks = [nextChunk];
            sumWidth = this.displayWidth(nextChunk);
          });
          wrappedLines.push(sumChunks.join(""));
        });
        return wrappedLines.join("\n");
      }
    };
    function stripColor(str) {
      const sgrPattern = /\x1b\[\d*(;\d*)*m/g;
      return str.replace(sgrPattern, "");
    }
    __name(stripColor, "stripColor");
    exports2.Help = Help2;
    exports2.stripColor = stripColor;
  }
});

// ../infrastructure/node_modules/commander/lib/option.js
var require_option = __commonJS({
  "../infrastructure/node_modules/commander/lib/option.js"(exports2) {
    var { InvalidArgumentError: InvalidArgumentError2 } = require_error();
    var Option2 = class {
      static {
        __name(this, "Option");
      }
      /**
       * Initialize a new `Option` with the given `flags` and `description`.
       *
       * @param {string} flags
       * @param {string} [description]
       */
      constructor(flags, description) {
        this.flags = flags;
        this.description = description || "";
        this.required = flags.includes("<");
        this.optional = flags.includes("[");
        this.variadic = /\w\.\.\.[>\]]$/.test(flags);
        this.mandatory = false;
        const optionFlags = splitOptionFlags(flags);
        this.short = optionFlags.shortFlag;
        this.long = optionFlags.longFlag;
        this.negate = false;
        if (this.long) {
          this.negate = this.long.startsWith("--no-");
        }
        this.defaultValue = void 0;
        this.defaultValueDescription = void 0;
        this.presetArg = void 0;
        this.envVar = void 0;
        this.parseArg = void 0;
        this.hidden = false;
        this.argChoices = void 0;
        this.conflictsWith = [];
        this.implied = void 0;
        this.helpGroupHeading = void 0;
      }
      /**
       * Set the default value, and optionally supply the description to be displayed in the help.
       *
       * @param {*} value
       * @param {string} [description]
       * @return {Option}
       */
      default(value, description) {
        this.defaultValue = value;
        this.defaultValueDescription = description;
        return this;
      }
      /**
       * Preset to use when option used without option-argument, especially optional but also boolean and negated.
       * The custom processing (parseArg) is called.
       *
       * @example
       * new Option('--color').default('GREYSCALE').preset('RGB');
       * new Option('--donate [amount]').preset('20').argParser(parseFloat);
       *
       * @param {*} arg
       * @return {Option}
       */
      preset(arg) {
        this.presetArg = arg;
        return this;
      }
      /**
       * Add option name(s) that conflict with this option.
       * An error will be displayed if conflicting options are found during parsing.
       *
       * @example
       * new Option('--rgb').conflicts('cmyk');
       * new Option('--js').conflicts(['ts', 'jsx']);
       *
       * @param {(string | string[])} names
       * @return {Option}
       */
      conflicts(names) {
        this.conflictsWith = this.conflictsWith.concat(names);
        return this;
      }
      /**
       * Specify implied option values for when this option is set and the implied options are not.
       *
       * The custom processing (parseArg) is not called on the implied values.
       *
       * @example
       * program
       *   .addOption(new Option('--log', 'write logging information to file'))
       *   .addOption(new Option('--trace', 'log extra details').implies({ log: 'trace.txt' }));
       *
       * @param {object} impliedOptionValues
       * @return {Option}
       */
      implies(impliedOptionValues) {
        let newImplied = impliedOptionValues;
        if (typeof impliedOptionValues === "string") {
          newImplied = { [impliedOptionValues]: true };
        }
        this.implied = Object.assign(this.implied || {}, newImplied);
        return this;
      }
      /**
       * Set environment variable to check for option value.
       *
       * An environment variable is only used if when processed the current option value is
       * undefined, or the source of the current value is 'default' or 'config' or 'env'.
       *
       * @param {string} name
       * @return {Option}
       */
      env(name) {
        this.envVar = name;
        return this;
      }
      /**
       * Set the custom handler for processing CLI option arguments into option values.
       *
       * @param {Function} [fn]
       * @return {Option}
       */
      argParser(fn) {
        this.parseArg = fn;
        return this;
      }
      /**
       * Whether the option is mandatory and must have a value after parsing.
       *
       * @param {boolean} [mandatory=true]
       * @return {Option}
       */
      makeOptionMandatory(mandatory = true) {
        this.mandatory = !!mandatory;
        return this;
      }
      /**
       * Hide option in help.
       *
       * @param {boolean} [hide=true]
       * @return {Option}
       */
      hideHelp(hide = true) {
        this.hidden = !!hide;
        return this;
      }
      /**
       * @package
       */
      _collectValue(value, previous) {
        if (previous === this.defaultValue || !Array.isArray(previous)) {
          return [value];
        }
        previous.push(value);
        return previous;
      }
      /**
       * Only allow option value to be one of choices.
       *
       * @param {string[]} values
       * @return {Option}
       */
      choices(values) {
        this.argChoices = values.slice();
        this.parseArg = (arg, previous) => {
          if (!this.argChoices.includes(arg)) {
            throw new InvalidArgumentError2(
              `Allowed choices are ${this.argChoices.join(", ")}.`
            );
          }
          if (this.variadic) {
            return this._collectValue(arg, previous);
          }
          return arg;
        };
        return this;
      }
      /**
       * Return option name.
       *
       * @return {string}
       */
      name() {
        if (this.long) {
          return this.long.replace(/^--/, "");
        }
        return this.short.replace(/^-/, "");
      }
      /**
       * Return option name, in a camelcase format that can be used
       * as an object attribute key.
       *
       * @return {string}
       */
      attributeName() {
        if (this.negate) {
          return camelcase(this.name().replace(/^no-/, ""));
        }
        return camelcase(this.name());
      }
      /**
       * Set the help group heading.
       *
       * @param {string} heading
       * @return {Option}
       */
      helpGroup(heading) {
        this.helpGroupHeading = heading;
        return this;
      }
      /**
       * Check if `arg` matches the short or long flag.
       *
       * @param {string} arg
       * @return {boolean}
       * @package
       */
      is(arg) {
        return this.short === arg || this.long === arg;
      }
      /**
       * Return whether a boolean option.
       *
       * Options are one of boolean, negated, required argument, or optional argument.
       *
       * @return {boolean}
       * @package
       */
      isBoolean() {
        return !this.required && !this.optional && !this.negate;
      }
    };
    var DualOptions = class {
      static {
        __name(this, "DualOptions");
      }
      /**
       * @param {Option[]} options
       */
      constructor(options) {
        this.positiveOptions = /* @__PURE__ */ new Map();
        this.negativeOptions = /* @__PURE__ */ new Map();
        this.dualOptions = /* @__PURE__ */ new Set();
        options.forEach((option) => {
          if (option.negate) {
            this.negativeOptions.set(option.attributeName(), option);
          } else {
            this.positiveOptions.set(option.attributeName(), option);
          }
        });
        this.negativeOptions.forEach((value, key) => {
          if (this.positiveOptions.has(key)) {
            this.dualOptions.add(key);
          }
        });
      }
      /**
       * Did the value come from the option, and not from possible matching dual option?
       *
       * @param {*} value
       * @param {Option} option
       * @returns {boolean}
       */
      valueFromOption(value, option) {
        const optionKey = option.attributeName();
        if (!this.dualOptions.has(optionKey)) return true;
        const preset = this.negativeOptions.get(optionKey).presetArg;
        const negativeValue = preset !== void 0 ? preset : false;
        return option.negate === (negativeValue === value);
      }
    };
    function camelcase(str) {
      return str.split("-").reduce((str2, word) => {
        return str2 + word[0].toUpperCase() + word.slice(1);
      });
    }
    __name(camelcase, "camelcase");
    function splitOptionFlags(flags) {
      let shortFlag;
      let longFlag;
      const shortFlagExp = /^-[^-]$/;
      const longFlagExp = /^--[^-]/;
      const flagParts = flags.split(/[ |,]+/).concat("guard");
      if (shortFlagExp.test(flagParts[0])) shortFlag = flagParts.shift();
      if (longFlagExp.test(flagParts[0])) longFlag = flagParts.shift();
      if (!shortFlag && shortFlagExp.test(flagParts[0]))
        shortFlag = flagParts.shift();
      if (!shortFlag && longFlagExp.test(flagParts[0])) {
        shortFlag = longFlag;
        longFlag = flagParts.shift();
      }
      if (flagParts[0].startsWith("-")) {
        const unsupportedFlag = flagParts[0];
        const baseError = `option creation failed due to '${unsupportedFlag}' in option flags '${flags}'`;
        if (/^-[^-][^-]/.test(unsupportedFlag))
          throw new Error(
            `${baseError}
- a short flag is a single dash and a single character
  - either use a single dash and a single character (for a short flag)
  - or use a double dash for a long option (and can have two, like '--ws, --workspace')`
          );
        if (shortFlagExp.test(unsupportedFlag))
          throw new Error(`${baseError}
- too many short flags`);
        if (longFlagExp.test(unsupportedFlag))
          throw new Error(`${baseError}
- too many long flags`);
        throw new Error(`${baseError}
- unrecognised flag format`);
      }
      if (shortFlag === void 0 && longFlag === void 0)
        throw new Error(
          `option creation failed due to no flags found in '${flags}'.`
        );
      return { shortFlag, longFlag };
    }
    __name(splitOptionFlags, "splitOptionFlags");
    exports2.Option = Option2;
    exports2.DualOptions = DualOptions;
  }
});

// ../infrastructure/node_modules/commander/lib/suggestSimilar.js
var require_suggestSimilar = __commonJS({
  "../infrastructure/node_modules/commander/lib/suggestSimilar.js"(exports2) {
    var maxDistance = 3;
    function editDistance(a, b) {
      if (Math.abs(a.length - b.length) > maxDistance)
        return Math.max(a.length, b.length);
      const d = [];
      for (let i = 0; i <= a.length; i++) {
        d[i] = [i];
      }
      for (let j = 0; j <= b.length; j++) {
        d[0][j] = j;
      }
      for (let j = 1; j <= b.length; j++) {
        for (let i = 1; i <= a.length; i++) {
          let cost = 1;
          if (a[i - 1] === b[j - 1]) {
            cost = 0;
          } else {
            cost = 1;
          }
          d[i][j] = Math.min(
            d[i - 1][j] + 1,
            // deletion
            d[i][j - 1] + 1,
            // insertion
            d[i - 1][j - 1] + cost
            // substitution
          );
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
            d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
          }
        }
      }
      return d[a.length][b.length];
    }
    __name(editDistance, "editDistance");
    function suggestSimilar(word, candidates) {
      if (!candidates || candidates.length === 0) return "";
      candidates = Array.from(new Set(candidates));
      const searchingOptions = word.startsWith("--");
      if (searchingOptions) {
        word = word.slice(2);
        candidates = candidates.map((candidate) => candidate.slice(2));
      }
      let similar = [];
      let bestDistance = maxDistance;
      const minSimilarity = 0.4;
      candidates.forEach((candidate) => {
        if (candidate.length <= 1) return;
        const distance = editDistance(word, candidate);
        const length = Math.max(word.length, candidate.length);
        const similarity = (length - distance) / length;
        if (similarity > minSimilarity) {
          if (distance < bestDistance) {
            bestDistance = distance;
            similar = [candidate];
          } else if (distance === bestDistance) {
            similar.push(candidate);
          }
        }
      });
      similar.sort((a, b) => a.localeCompare(b));
      if (searchingOptions) {
        similar = similar.map((candidate) => `--${candidate}`);
      }
      if (similar.length > 1) {
        return `
(Did you mean one of ${similar.join(", ")}?)`;
      }
      if (similar.length === 1) {
        return `
(Did you mean ${similar[0]}?)`;
      }
      return "";
    }
    __name(suggestSimilar, "suggestSimilar");
    exports2.suggestSimilar = suggestSimilar;
  }
});

// ../infrastructure/node_modules/commander/lib/command.js
var require_command = __commonJS({
  "../infrastructure/node_modules/commander/lib/command.js"(exports2) {
    var EventEmitter = require("node:events").EventEmitter;
    var childProcess = require("node:child_process");
    var path = require("node:path");
    var fs = require("node:fs");
    var process2 = require("node:process");
    var { Argument: Argument2, humanReadableArgName } = require_argument();
    var { CommanderError: CommanderError2 } = require_error();
    var { Help: Help2, stripColor } = require_help();
    var { Option: Option2, DualOptions } = require_option();
    var { suggestSimilar } = require_suggestSimilar();
    var Command2 = class _Command extends EventEmitter {
      static {
        __name(this, "Command");
      }
      /**
       * Initialize a new `Command`.
       *
       * @param {string} [name]
       */
      constructor(name) {
        super();
        this.commands = [];
        this.options = [];
        this.parent = null;
        this._allowUnknownOption = false;
        this._allowExcessArguments = false;
        this.registeredArguments = [];
        this._args = this.registeredArguments;
        this.args = [];
        this.rawArgs = [];
        this.processedArgs = [];
        this._scriptPath = null;
        this._name = name || "";
        this._optionValues = {};
        this._optionValueSources = {};
        this._storeOptionsAsProperties = false;
        this._actionHandler = null;
        this._executableHandler = false;
        this._executableFile = null;
        this._executableDir = null;
        this._defaultCommandName = null;
        this._exitCallback = null;
        this._aliases = [];
        this._combineFlagAndOptionalValue = true;
        this._description = "";
        this._summary = "";
        this._argsDescription = void 0;
        this._enablePositionalOptions = false;
        this._passThroughOptions = false;
        this._lifeCycleHooks = {};
        this._showHelpAfterError = false;
        this._showSuggestionAfterError = true;
        this._savedState = null;
        this._outputConfiguration = {
          writeOut: /* @__PURE__ */ __name((str) => process2.stdout.write(str), "writeOut"),
          writeErr: /* @__PURE__ */ __name((str) => process2.stderr.write(str), "writeErr"),
          outputError: /* @__PURE__ */ __name((str, write) => write(str), "outputError"),
          getOutHelpWidth: /* @__PURE__ */ __name(() => process2.stdout.isTTY ? process2.stdout.columns : void 0, "getOutHelpWidth"),
          getErrHelpWidth: /* @__PURE__ */ __name(() => process2.stderr.isTTY ? process2.stderr.columns : void 0, "getErrHelpWidth"),
          getOutHasColors: /* @__PURE__ */ __name(() => useColor() ?? (process2.stdout.isTTY && process2.stdout.hasColors?.()), "getOutHasColors"),
          getErrHasColors: /* @__PURE__ */ __name(() => useColor() ?? (process2.stderr.isTTY && process2.stderr.hasColors?.()), "getErrHasColors"),
          stripColor: /* @__PURE__ */ __name((str) => stripColor(str), "stripColor")
        };
        this._hidden = false;
        this._helpOption = void 0;
        this._addImplicitHelpCommand = void 0;
        this._helpCommand = void 0;
        this._helpConfiguration = {};
        this._helpGroupHeading = void 0;
        this._defaultCommandGroup = void 0;
        this._defaultOptionGroup = void 0;
      }
      /**
       * Copy settings that are useful to have in common across root command and subcommands.
       *
       * (Used internally when adding a command using `.command()` so subcommands inherit parent settings.)
       *
       * @param {Command} sourceCommand
       * @return {Command} `this` command for chaining
       */
      copyInheritedSettings(sourceCommand) {
        this._outputConfiguration = sourceCommand._outputConfiguration;
        this._helpOption = sourceCommand._helpOption;
        this._helpCommand = sourceCommand._helpCommand;
        this._helpConfiguration = sourceCommand._helpConfiguration;
        this._exitCallback = sourceCommand._exitCallback;
        this._storeOptionsAsProperties = sourceCommand._storeOptionsAsProperties;
        this._combineFlagAndOptionalValue = sourceCommand._combineFlagAndOptionalValue;
        this._allowExcessArguments = sourceCommand._allowExcessArguments;
        this._enablePositionalOptions = sourceCommand._enablePositionalOptions;
        this._showHelpAfterError = sourceCommand._showHelpAfterError;
        this._showSuggestionAfterError = sourceCommand._showSuggestionAfterError;
        return this;
      }
      /**
       * @returns {Command[]}
       * @private
       */
      _getCommandAndAncestors() {
        const result = [];
        for (let command = this; command; command = command.parent) {
          result.push(command);
        }
        return result;
      }
      /**
       * Define a command.
       *
       * There are two styles of command: pay attention to where to put the description.
       *
       * @example
       * // Command implemented using action handler (description is supplied separately to `.command`)
       * program
       *   .command('clone <source> [destination]')
       *   .description('clone a repository into a newly created directory')
       *   .action((source, destination) => {
       *     console.log('clone command called');
       *   });
       *
       * // Command implemented using separate executable file (description is second parameter to `.command`)
       * program
       *   .command('start <service>', 'start named service')
       *   .command('stop [service]', 'stop named service, or all if no name supplied');
       *
       * @param {string} nameAndArgs - command name and arguments, args are `<required>` or `[optional]` and last may also be `variadic...`
       * @param {(object | string)} [actionOptsOrExecDesc] - configuration options (for action), or description (for executable)
       * @param {object} [execOpts] - configuration options (for executable)
       * @return {Command} returns new command for action handler, or `this` for executable command
       */
      command(nameAndArgs, actionOptsOrExecDesc, execOpts) {
        let desc = actionOptsOrExecDesc;
        let opts = execOpts;
        if (typeof desc === "object" && desc !== null) {
          opts = desc;
          desc = null;
        }
        opts = opts || {};
        const [, name, args] = nameAndArgs.match(/([^ ]+) *(.*)/);
        const cmd = this.createCommand(name);
        if (desc) {
          cmd.description(desc);
          cmd._executableHandler = true;
        }
        if (opts.isDefault) this._defaultCommandName = cmd._name;
        cmd._hidden = !!(opts.noHelp || opts.hidden);
        cmd._executableFile = opts.executableFile || null;
        if (args) cmd.arguments(args);
        this._registerCommand(cmd);
        cmd.parent = this;
        cmd.copyInheritedSettings(this);
        if (desc) return this;
        return cmd;
      }
      /**
       * Factory routine to create a new unattached command.
       *
       * See .command() for creating an attached subcommand, which uses this routine to
       * create the command. You can override createCommand to customise subcommands.
       *
       * @param {string} [name]
       * @return {Command} new command
       */
      createCommand(name) {
        return new _Command(name);
      }
      /**
       * You can customise the help with a subclass of Help by overriding createHelp,
       * or by overriding Help properties using configureHelp().
       *
       * @return {Help}
       */
      createHelp() {
        return Object.assign(new Help2(), this.configureHelp());
      }
      /**
       * You can customise the help by overriding Help properties using configureHelp(),
       * or with a subclass of Help by overriding createHelp().
       *
       * @param {object} [configuration] - configuration options
       * @return {(Command | object)} `this` command for chaining, or stored configuration
       */
      configureHelp(configuration) {
        if (configuration === void 0) return this._helpConfiguration;
        this._helpConfiguration = configuration;
        return this;
      }
      /**
       * The default output goes to stdout and stderr. You can customise this for special
       * applications. You can also customise the display of errors by overriding outputError.
       *
       * The configuration properties are all functions:
       *
       *     // change how output being written, defaults to stdout and stderr
       *     writeOut(str)
       *     writeErr(str)
       *     // change how output being written for errors, defaults to writeErr
       *     outputError(str, write) // used for displaying errors and not used for displaying help
       *     // specify width for wrapping help
       *     getOutHelpWidth()
       *     getErrHelpWidth()
       *     // color support, currently only used with Help
       *     getOutHasColors()
       *     getErrHasColors()
       *     stripColor() // used to remove ANSI escape codes if output does not have colors
       *
       * @param {object} [configuration] - configuration options
       * @return {(Command | object)} `this` command for chaining, or stored configuration
       */
      configureOutput(configuration) {
        if (configuration === void 0) return this._outputConfiguration;
        this._outputConfiguration = {
          ...this._outputConfiguration,
          ...configuration
        };
        return this;
      }
      /**
       * Display the help or a custom message after an error occurs.
       *
       * @param {(boolean|string)} [displayHelp]
       * @return {Command} `this` command for chaining
       */
      showHelpAfterError(displayHelp = true) {
        if (typeof displayHelp !== "string") displayHelp = !!displayHelp;
        this._showHelpAfterError = displayHelp;
        return this;
      }
      /**
       * Display suggestion of similar commands for unknown commands, or options for unknown options.
       *
       * @param {boolean} [displaySuggestion]
       * @return {Command} `this` command for chaining
       */
      showSuggestionAfterError(displaySuggestion = true) {
        this._showSuggestionAfterError = !!displaySuggestion;
        return this;
      }
      /**
       * Add a prepared subcommand.
       *
       * See .command() for creating an attached subcommand which inherits settings from its parent.
       *
       * @param {Command} cmd - new subcommand
       * @param {object} [opts] - configuration options
       * @return {Command} `this` command for chaining
       */
      addCommand(cmd, opts) {
        if (!cmd._name) {
          throw new Error(`Command passed to .addCommand() must have a name
- specify the name in Command constructor or using .name()`);
        }
        opts = opts || {};
        if (opts.isDefault) this._defaultCommandName = cmd._name;
        if (opts.noHelp || opts.hidden) cmd._hidden = true;
        this._registerCommand(cmd);
        cmd.parent = this;
        cmd._checkForBrokenPassThrough();
        return this;
      }
      /**
       * Factory routine to create a new unattached argument.
       *
       * See .argument() for creating an attached argument, which uses this routine to
       * create the argument. You can override createArgument to return a custom argument.
       *
       * @param {string} name
       * @param {string} [description]
       * @return {Argument} new argument
       */
      createArgument(name, description) {
        return new Argument2(name, description);
      }
      /**
       * Define argument syntax for command.
       *
       * The default is that the argument is required, and you can explicitly
       * indicate this with <> around the name. Put [] around the name for an optional argument.
       *
       * @example
       * program.argument('<input-file>');
       * program.argument('[output-file]');
       *
       * @param {string} name
       * @param {string} [description]
       * @param {(Function|*)} [parseArg] - custom argument processing function or default value
       * @param {*} [defaultValue]
       * @return {Command} `this` command for chaining
       */
      argument(name, description, parseArg, defaultValue) {
        const argument = this.createArgument(name, description);
        if (typeof parseArg === "function") {
          argument.default(defaultValue).argParser(parseArg);
        } else {
          argument.default(parseArg);
        }
        this.addArgument(argument);
        return this;
      }
      /**
       * Define argument syntax for command, adding multiple at once (without descriptions).
       *
       * See also .argument().
       *
       * @example
       * program.arguments('<cmd> [env]');
       *
       * @param {string} names
       * @return {Command} `this` command for chaining
       */
      arguments(names) {
        names.trim().split(/ +/).forEach((detail) => {
          this.argument(detail);
        });
        return this;
      }
      /**
       * Define argument syntax for command, adding a prepared argument.
       *
       * @param {Argument} argument
       * @return {Command} `this` command for chaining
       */
      addArgument(argument) {
        const previousArgument = this.registeredArguments.slice(-1)[0];
        if (previousArgument?.variadic) {
          throw new Error(
            `only the last argument can be variadic '${previousArgument.name()}'`
          );
        }
        if (argument.required && argument.defaultValue !== void 0 && argument.parseArg === void 0) {
          throw new Error(
            `a default value for a required argument is never used: '${argument.name()}'`
          );
        }
        this.registeredArguments.push(argument);
        return this;
      }
      /**
       * Customise or override default help command. By default a help command is automatically added if your command has subcommands.
       *
       * @example
       *    program.helpCommand('help [cmd]');
       *    program.helpCommand('help [cmd]', 'show help');
       *    program.helpCommand(false); // suppress default help command
       *    program.helpCommand(true); // add help command even if no subcommands
       *
       * @param {string|boolean} enableOrNameAndArgs - enable with custom name and/or arguments, or boolean to override whether added
       * @param {string} [description] - custom description
       * @return {Command} `this` command for chaining
       */
      helpCommand(enableOrNameAndArgs, description) {
        if (typeof enableOrNameAndArgs === "boolean") {
          this._addImplicitHelpCommand = enableOrNameAndArgs;
          if (enableOrNameAndArgs && this._defaultCommandGroup) {
            this._initCommandGroup(this._getHelpCommand());
          }
          return this;
        }
        const nameAndArgs = enableOrNameAndArgs ?? "help [command]";
        const [, helpName, helpArgs] = nameAndArgs.match(/([^ ]+) *(.*)/);
        const helpDescription = description ?? "display help for command";
        const helpCommand = this.createCommand(helpName);
        helpCommand.helpOption(false);
        if (helpArgs) helpCommand.arguments(helpArgs);
        if (helpDescription) helpCommand.description(helpDescription);
        this._addImplicitHelpCommand = true;
        this._helpCommand = helpCommand;
        if (enableOrNameAndArgs || description) this._initCommandGroup(helpCommand);
        return this;
      }
      /**
       * Add prepared custom help command.
       *
       * @param {(Command|string|boolean)} helpCommand - custom help command, or deprecated enableOrNameAndArgs as for `.helpCommand()`
       * @param {string} [deprecatedDescription] - deprecated custom description used with custom name only
       * @return {Command} `this` command for chaining
       */
      addHelpCommand(helpCommand, deprecatedDescription) {
        if (typeof helpCommand !== "object") {
          this.helpCommand(helpCommand, deprecatedDescription);
          return this;
        }
        this._addImplicitHelpCommand = true;
        this._helpCommand = helpCommand;
        this._initCommandGroup(helpCommand);
        return this;
      }
      /**
       * Lazy create help command.
       *
       * @return {(Command|null)}
       * @package
       */
      _getHelpCommand() {
        const hasImplicitHelpCommand = this._addImplicitHelpCommand ?? (this.commands.length && !this._actionHandler && !this._findCommand("help"));
        if (hasImplicitHelpCommand) {
          if (this._helpCommand === void 0) {
            this.helpCommand(void 0, void 0);
          }
          return this._helpCommand;
        }
        return null;
      }
      /**
       * Add hook for life cycle event.
       *
       * @param {string} event
       * @param {Function} listener
       * @return {Command} `this` command for chaining
       */
      hook(event, listener) {
        const allowedValues = ["preSubcommand", "preAction", "postAction"];
        if (!allowedValues.includes(event)) {
          throw new Error(`Unexpected value for event passed to hook : '${event}'.
Expecting one of '${allowedValues.join("', '")}'`);
        }
        if (this._lifeCycleHooks[event]) {
          this._lifeCycleHooks[event].push(listener);
        } else {
          this._lifeCycleHooks[event] = [listener];
        }
        return this;
      }
      /**
       * Register callback to use as replacement for calling process.exit.
       *
       * @param {Function} [fn] optional callback which will be passed a CommanderError, defaults to throwing
       * @return {Command} `this` command for chaining
       */
      exitOverride(fn) {
        if (fn) {
          this._exitCallback = fn;
        } else {
          this._exitCallback = (err) => {
            if (err.code !== "commander.executeSubCommandAsync") {
              throw err;
            } else {
            }
          };
        }
        return this;
      }
      /**
       * Call process.exit, and _exitCallback if defined.
       *
       * @param {number} exitCode exit code for using with process.exit
       * @param {string} code an id string representing the error
       * @param {string} message human-readable description of the error
       * @return never
       * @private
       */
      _exit(exitCode, code, message) {
        if (this._exitCallback) {
          this._exitCallback(new CommanderError2(exitCode, code, message));
        }
        process2.exit(exitCode);
      }
      /**
       * Register callback `fn` for the command.
       *
       * @example
       * program
       *   .command('serve')
       *   .description('start service')
       *   .action(function() {
       *      // do work here
       *   });
       *
       * @param {Function} fn
       * @return {Command} `this` command for chaining
       */
      action(fn) {
        const listener = /* @__PURE__ */ __name((args) => {
          const expectedArgsCount = this.registeredArguments.length;
          const actionArgs = args.slice(0, expectedArgsCount);
          if (this._storeOptionsAsProperties) {
            actionArgs[expectedArgsCount] = this;
          } else {
            actionArgs[expectedArgsCount] = this.opts();
          }
          actionArgs.push(this);
          return fn.apply(this, actionArgs);
        }, "listener");
        this._actionHandler = listener;
        return this;
      }
      /**
       * Factory routine to create a new unattached option.
       *
       * See .option() for creating an attached option, which uses this routine to
       * create the option. You can override createOption to return a custom option.
       *
       * @param {string} flags
       * @param {string} [description]
       * @return {Option} new option
       */
      createOption(flags, description) {
        return new Option2(flags, description);
      }
      /**
       * Wrap parseArgs to catch 'commander.invalidArgument'.
       *
       * @param {(Option | Argument)} target
       * @param {string} value
       * @param {*} previous
       * @param {string} invalidArgumentMessage
       * @private
       */
      _callParseArg(target, value, previous, invalidArgumentMessage) {
        try {
          return target.parseArg(value, previous);
        } catch (err) {
          if (err.code === "commander.invalidArgument") {
            const message = `${invalidArgumentMessage} ${err.message}`;
            this.error(message, { exitCode: err.exitCode, code: err.code });
          }
          throw err;
        }
      }
      /**
       * Check for option flag conflicts.
       * Register option if no conflicts found, or throw on conflict.
       *
       * @param {Option} option
       * @private
       */
      _registerOption(option) {
        const matchingOption = option.short && this._findOption(option.short) || option.long && this._findOption(option.long);
        if (matchingOption) {
          const matchingFlag = option.long && this._findOption(option.long) ? option.long : option.short;
          throw new Error(`Cannot add option '${option.flags}'${this._name && ` to command '${this._name}'`} due to conflicting flag '${matchingFlag}'
-  already used by option '${matchingOption.flags}'`);
        }
        this._initOptionGroup(option);
        this.options.push(option);
      }
      /**
       * Check for command name and alias conflicts with existing commands.
       * Register command if no conflicts found, or throw on conflict.
       *
       * @param {Command} command
       * @private
       */
      _registerCommand(command) {
        const knownBy = /* @__PURE__ */ __name((cmd) => {
          return [cmd.name()].concat(cmd.aliases());
        }, "knownBy");
        const alreadyUsed = knownBy(command).find(
          (name) => this._findCommand(name)
        );
        if (alreadyUsed) {
          const existingCmd = knownBy(this._findCommand(alreadyUsed)).join("|");
          const newCmd = knownBy(command).join("|");
          throw new Error(
            `cannot add command '${newCmd}' as already have command '${existingCmd}'`
          );
        }
        this._initCommandGroup(command);
        this.commands.push(command);
      }
      /**
       * Add an option.
       *
       * @param {Option} option
       * @return {Command} `this` command for chaining
       */
      addOption(option) {
        this._registerOption(option);
        const oname = option.name();
        const name = option.attributeName();
        if (option.negate) {
          const positiveLongFlag = option.long.replace(/^--no-/, "--");
          if (!this._findOption(positiveLongFlag)) {
            this.setOptionValueWithSource(
              name,
              option.defaultValue === void 0 ? true : option.defaultValue,
              "default"
            );
          }
        } else if (option.defaultValue !== void 0) {
          this.setOptionValueWithSource(name, option.defaultValue, "default");
        }
        const handleOptionValue = /* @__PURE__ */ __name((val, invalidValueMessage, valueSource) => {
          if (val == null && option.presetArg !== void 0) {
            val = option.presetArg;
          }
          const oldValue = this.getOptionValue(name);
          if (val !== null && option.parseArg) {
            val = this._callParseArg(option, val, oldValue, invalidValueMessage);
          } else if (val !== null && option.variadic) {
            val = option._collectValue(val, oldValue);
          }
          if (val == null) {
            if (option.negate) {
              val = false;
            } else if (option.isBoolean() || option.optional) {
              val = true;
            } else {
              val = "";
            }
          }
          this.setOptionValueWithSource(name, val, valueSource);
        }, "handleOptionValue");
        this.on("option:" + oname, (val) => {
          const invalidValueMessage = `error: option '${option.flags}' argument '${val}' is invalid.`;
          handleOptionValue(val, invalidValueMessage, "cli");
        });
        if (option.envVar) {
          this.on("optionEnv:" + oname, (val) => {
            const invalidValueMessage = `error: option '${option.flags}' value '${val}' from env '${option.envVar}' is invalid.`;
            handleOptionValue(val, invalidValueMessage, "env");
          });
        }
        return this;
      }
      /**
       * Internal implementation shared by .option() and .requiredOption()
       *
       * @return {Command} `this` command for chaining
       * @private
       */
      _optionEx(config, flags, description, fn, defaultValue) {
        if (typeof flags === "object" && flags instanceof Option2) {
          throw new Error(
            "To add an Option object use addOption() instead of option() or requiredOption()"
          );
        }
        const option = this.createOption(flags, description);
        option.makeOptionMandatory(!!config.mandatory);
        if (typeof fn === "function") {
          option.default(defaultValue).argParser(fn);
        } else if (fn instanceof RegExp) {
          const regex = fn;
          fn = /* @__PURE__ */ __name((val, def) => {
            const m = regex.exec(val);
            return m ? m[0] : def;
          }, "fn");
          option.default(defaultValue).argParser(fn);
        } else {
          option.default(fn);
        }
        return this.addOption(option);
      }
      /**
       * Define option with `flags`, `description`, and optional argument parsing function or `defaultValue` or both.
       *
       * The `flags` string contains the short and/or long flags, separated by comma, a pipe or space. A required
       * option-argument is indicated by `<>` and an optional option-argument by `[]`.
       *
       * See the README for more details, and see also addOption() and requiredOption().
       *
       * @example
       * program
       *     .option('-p, --pepper', 'add pepper')
       *     .option('--pt, --pizza-type <TYPE>', 'type of pizza') // required option-argument
       *     .option('-c, --cheese [CHEESE]', 'add extra cheese', 'mozzarella') // optional option-argument with default
       *     .option('-t, --tip <VALUE>', 'add tip to purchase cost', parseFloat) // custom parse function
       *
       * @param {string} flags
       * @param {string} [description]
       * @param {(Function|*)} [parseArg] - custom option processing function or default value
       * @param {*} [defaultValue]
       * @return {Command} `this` command for chaining
       */
      option(flags, description, parseArg, defaultValue) {
        return this._optionEx({}, flags, description, parseArg, defaultValue);
      }
      /**
       * Add a required option which must have a value after parsing. This usually means
       * the option must be specified on the command line. (Otherwise the same as .option().)
       *
       * The `flags` string contains the short and/or long flags, separated by comma, a pipe or space.
       *
       * @param {string} flags
       * @param {string} [description]
       * @param {(Function|*)} [parseArg] - custom option processing function or default value
       * @param {*} [defaultValue]
       * @return {Command} `this` command for chaining
       */
      requiredOption(flags, description, parseArg, defaultValue) {
        return this._optionEx(
          { mandatory: true },
          flags,
          description,
          parseArg,
          defaultValue
        );
      }
      /**
       * Alter parsing of short flags with optional values.
       *
       * @example
       * // for `.option('-f,--flag [value]'):
       * program.combineFlagAndOptionalValue(true);  // `-f80` is treated like `--flag=80`, this is the default behaviour
       * program.combineFlagAndOptionalValue(false) // `-fb` is treated like `-f -b`
       *
       * @param {boolean} [combine] - if `true` or omitted, an optional value can be specified directly after the flag.
       * @return {Command} `this` command for chaining
       */
      combineFlagAndOptionalValue(combine = true) {
        this._combineFlagAndOptionalValue = !!combine;
        return this;
      }
      /**
       * Allow unknown options on the command line.
       *
       * @param {boolean} [allowUnknown] - if `true` or omitted, no error will be thrown for unknown options.
       * @return {Command} `this` command for chaining
       */
      allowUnknownOption(allowUnknown = true) {
        this._allowUnknownOption = !!allowUnknown;
        return this;
      }
      /**
       * Allow excess command-arguments on the command line. Pass false to make excess arguments an error.
       *
       * @param {boolean} [allowExcess] - if `true` or omitted, no error will be thrown for excess arguments.
       * @return {Command} `this` command for chaining
       */
      allowExcessArguments(allowExcess = true) {
        this._allowExcessArguments = !!allowExcess;
        return this;
      }
      /**
       * Enable positional options. Positional means global options are specified before subcommands which lets
       * subcommands reuse the same option names, and also enables subcommands to turn on passThroughOptions.
       * The default behaviour is non-positional and global options may appear anywhere on the command line.
       *
       * @param {boolean} [positional]
       * @return {Command} `this` command for chaining
       */
      enablePositionalOptions(positional = true) {
        this._enablePositionalOptions = !!positional;
        return this;
      }
      /**
       * Pass through options that come after command-arguments rather than treat them as command-options,
       * so actual command-options come before command-arguments. Turning this on for a subcommand requires
       * positional options to have been enabled on the program (parent commands).
       * The default behaviour is non-positional and options may appear before or after command-arguments.
       *
       * @param {boolean} [passThrough] for unknown options.
       * @return {Command} `this` command for chaining
       */
      passThroughOptions(passThrough = true) {
        this._passThroughOptions = !!passThrough;
        this._checkForBrokenPassThrough();
        return this;
      }
      /**
       * @private
       */
      _checkForBrokenPassThrough() {
        if (this.parent && this._passThroughOptions && !this.parent._enablePositionalOptions) {
          throw new Error(
            `passThroughOptions cannot be used for '${this._name}' without turning on enablePositionalOptions for parent command(s)`
          );
        }
      }
      /**
       * Whether to store option values as properties on command object,
       * or store separately (specify false). In both cases the option values can be accessed using .opts().
       *
       * @param {boolean} [storeAsProperties=true]
       * @return {Command} `this` command for chaining
       */
      storeOptionsAsProperties(storeAsProperties = true) {
        if (this.options.length) {
          throw new Error("call .storeOptionsAsProperties() before adding options");
        }
        if (Object.keys(this._optionValues).length) {
          throw new Error(
            "call .storeOptionsAsProperties() before setting option values"
          );
        }
        this._storeOptionsAsProperties = !!storeAsProperties;
        return this;
      }
      /**
       * Retrieve option value.
       *
       * @param {string} key
       * @return {object} value
       */
      getOptionValue(key) {
        if (this._storeOptionsAsProperties) {
          return this[key];
        }
        return this._optionValues[key];
      }
      /**
       * Store option value.
       *
       * @param {string} key
       * @param {object} value
       * @return {Command} `this` command for chaining
       */
      setOptionValue(key, value) {
        return this.setOptionValueWithSource(key, value, void 0);
      }
      /**
       * Store option value and where the value came from.
       *
       * @param {string} key
       * @param {object} value
       * @param {string} source - expected values are default/config/env/cli/implied
       * @return {Command} `this` command for chaining
       */
      setOptionValueWithSource(key, value, source) {
        if (this._storeOptionsAsProperties) {
          this[key] = value;
        } else {
          this._optionValues[key] = value;
        }
        this._optionValueSources[key] = source;
        return this;
      }
      /**
       * Get source of option value.
       * Expected values are default | config | env | cli | implied
       *
       * @param {string} key
       * @return {string}
       */
      getOptionValueSource(key) {
        return this._optionValueSources[key];
      }
      /**
       * Get source of option value. See also .optsWithGlobals().
       * Expected values are default | config | env | cli | implied
       *
       * @param {string} key
       * @return {string}
       */
      getOptionValueSourceWithGlobals(key) {
        let source;
        this._getCommandAndAncestors().forEach((cmd) => {
          if (cmd.getOptionValueSource(key) !== void 0) {
            source = cmd.getOptionValueSource(key);
          }
        });
        return source;
      }
      /**
       * Get user arguments from implied or explicit arguments.
       * Side-effects: set _scriptPath if args included script. Used for default program name, and subcommand searches.
       *
       * @private
       */
      _prepareUserArgs(argv, parseOptions) {
        if (argv !== void 0 && !Array.isArray(argv)) {
          throw new Error("first parameter to parse must be array or undefined");
        }
        parseOptions = parseOptions || {};
        if (argv === void 0 && parseOptions.from === void 0) {
          if (process2.versions?.electron) {
            parseOptions.from = "electron";
          }
          const execArgv = process2.execArgv ?? [];
          if (execArgv.includes("-e") || execArgv.includes("--eval") || execArgv.includes("-p") || execArgv.includes("--print")) {
            parseOptions.from = "eval";
          }
        }
        if (argv === void 0) {
          argv = process2.argv;
        }
        this.rawArgs = argv.slice();
        let userArgs;
        switch (parseOptions.from) {
          case void 0:
          case "node":
            this._scriptPath = argv[1];
            userArgs = argv.slice(2);
            break;
          case "electron":
            if (process2.defaultApp) {
              this._scriptPath = argv[1];
              userArgs = argv.slice(2);
            } else {
              userArgs = argv.slice(1);
            }
            break;
          case "user":
            userArgs = argv.slice(0);
            break;
          case "eval":
            userArgs = argv.slice(1);
            break;
          default:
            throw new Error(
              `unexpected parse option { from: '${parseOptions.from}' }`
            );
        }
        if (!this._name && this._scriptPath)
          this.nameFromFilename(this._scriptPath);
        this._name = this._name || "program";
        return userArgs;
      }
      /**
       * Parse `argv`, setting options and invoking commands when defined.
       *
       * Use parseAsync instead of parse if any of your action handlers are async.
       *
       * Call with no parameters to parse `process.argv`. Detects Electron and special node options like `node --eval`. Easy mode!
       *
       * Or call with an array of strings to parse, and optionally where the user arguments start by specifying where the arguments are `from`:
       * - `'node'`: default, `argv[0]` is the application and `argv[1]` is the script being run, with user arguments after that
       * - `'electron'`: `argv[0]` is the application and `argv[1]` varies depending on whether the electron application is packaged
       * - `'user'`: just user arguments
       *
       * @example
       * program.parse(); // parse process.argv and auto-detect electron and special node flags
       * program.parse(process.argv); // assume argv[0] is app and argv[1] is script
       * program.parse(my-args, { from: 'user' }); // just user supplied arguments, nothing special about argv[0]
       *
       * @param {string[]} [argv] - optional, defaults to process.argv
       * @param {object} [parseOptions] - optionally specify style of options with from: node/user/electron
       * @param {string} [parseOptions.from] - where the args are from: 'node', 'user', 'electron'
       * @return {Command} `this` command for chaining
       */
      parse(argv, parseOptions) {
        this._prepareForParse();
        const userArgs = this._prepareUserArgs(argv, parseOptions);
        this._parseCommand([], userArgs);
        return this;
      }
      /**
       * Parse `argv`, setting options and invoking commands when defined.
       *
       * Call with no parameters to parse `process.argv`. Detects Electron and special node options like `node --eval`. Easy mode!
       *
       * Or call with an array of strings to parse, and optionally where the user arguments start by specifying where the arguments are `from`:
       * - `'node'`: default, `argv[0]` is the application and `argv[1]` is the script being run, with user arguments after that
       * - `'electron'`: `argv[0]` is the application and `argv[1]` varies depending on whether the electron application is packaged
       * - `'user'`: just user arguments
       *
       * @example
       * await program.parseAsync(); // parse process.argv and auto-detect electron and special node flags
       * await program.parseAsync(process.argv); // assume argv[0] is app and argv[1] is script
       * await program.parseAsync(my-args, { from: 'user' }); // just user supplied arguments, nothing special about argv[0]
       *
       * @param {string[]} [argv]
       * @param {object} [parseOptions]
       * @param {string} parseOptions.from - where the args are from: 'node', 'user', 'electron'
       * @return {Promise}
       */
      async parseAsync(argv, parseOptions) {
        this._prepareForParse();
        const userArgs = this._prepareUserArgs(argv, parseOptions);
        await this._parseCommand([], userArgs);
        return this;
      }
      _prepareForParse() {
        if (this._savedState === null) {
          this.saveStateBeforeParse();
        } else {
          this.restoreStateBeforeParse();
        }
      }
      /**
       * Called the first time parse is called to save state and allow a restore before subsequent calls to parse.
       * Not usually called directly, but available for subclasses to save their custom state.
       *
       * This is called in a lazy way. Only commands used in parsing chain will have state saved.
       */
      saveStateBeforeParse() {
        this._savedState = {
          // name is stable if supplied by author, but may be unspecified for root command and deduced during parsing
          _name: this._name,
          // option values before parse have default values (including false for negated options)
          // shallow clones
          _optionValues: { ...this._optionValues },
          _optionValueSources: { ...this._optionValueSources }
        };
      }
      /**
       * Restore state before parse for calls after the first.
       * Not usually called directly, but available for subclasses to save their custom state.
       *
       * This is called in a lazy way. Only commands used in parsing chain will have state restored.
       */
      restoreStateBeforeParse() {
        if (this._storeOptionsAsProperties)
          throw new Error(`Can not call parse again when storeOptionsAsProperties is true.
- either make a new Command for each call to parse, or stop storing options as properties`);
        this._name = this._savedState._name;
        this._scriptPath = null;
        this.rawArgs = [];
        this._optionValues = { ...this._savedState._optionValues };
        this._optionValueSources = { ...this._savedState._optionValueSources };
        this.args = [];
        this.processedArgs = [];
      }
      /**
       * Throw if expected executable is missing. Add lots of help for author.
       *
       * @param {string} executableFile
       * @param {string} executableDir
       * @param {string} subcommandName
       */
      _checkForMissingExecutable(executableFile, executableDir, subcommandName) {
        if (fs.existsSync(executableFile)) return;
        const executableDirMessage = executableDir ? `searched for local subcommand relative to directory '${executableDir}'` : "no directory for search for local subcommand, use .executableDir() to supply a custom directory";
        const executableMissing = `'${executableFile}' does not exist
 - if '${subcommandName}' is not meant to be an executable command, remove description parameter from '.command()' and use '.description()' instead
 - if the default executable name is not suitable, use the executableFile option to supply a custom name or path
 - ${executableDirMessage}`;
        throw new Error(executableMissing);
      }
      /**
       * Execute a sub-command executable.
       *
       * @private
       */
      _executeSubCommand(subcommand, args) {
        args = args.slice();
        let launchWithNode = false;
        const sourceExt = [".js", ".ts", ".tsx", ".mjs", ".cjs"];
        function findFile(baseDir, baseName) {
          const localBin = path.resolve(baseDir, baseName);
          if (fs.existsSync(localBin)) return localBin;
          if (sourceExt.includes(path.extname(baseName))) return void 0;
          const foundExt = sourceExt.find(
            (ext) => fs.existsSync(`${localBin}${ext}`)
          );
          if (foundExt) return `${localBin}${foundExt}`;
          return void 0;
        }
        __name(findFile, "findFile");
        this._checkForMissingMandatoryOptions();
        this._checkForConflictingOptions();
        let executableFile = subcommand._executableFile || `${this._name}-${subcommand._name}`;
        let executableDir = this._executableDir || "";
        if (this._scriptPath) {
          let resolvedScriptPath;
          try {
            resolvedScriptPath = fs.realpathSync(this._scriptPath);
          } catch {
            resolvedScriptPath = this._scriptPath;
          }
          executableDir = path.resolve(
            path.dirname(resolvedScriptPath),
            executableDir
          );
        }
        if (executableDir) {
          let localFile = findFile(executableDir, executableFile);
          if (!localFile && !subcommand._executableFile && this._scriptPath) {
            const legacyName = path.basename(
              this._scriptPath,
              path.extname(this._scriptPath)
            );
            if (legacyName !== this._name) {
              localFile = findFile(
                executableDir,
                `${legacyName}-${subcommand._name}`
              );
            }
          }
          executableFile = localFile || executableFile;
        }
        launchWithNode = sourceExt.includes(path.extname(executableFile));
        let proc;
        if (process2.platform !== "win32") {
          if (launchWithNode) {
            args.unshift(executableFile);
            args = incrementNodeInspectorPort(process2.execArgv).concat(args);
            proc = childProcess.spawn(process2.argv[0], args, { stdio: "inherit" });
          } else {
            proc = childProcess.spawn(executableFile, args, { stdio: "inherit" });
          }
        } else {
          this._checkForMissingExecutable(
            executableFile,
            executableDir,
            subcommand._name
          );
          args.unshift(executableFile);
          args = incrementNodeInspectorPort(process2.execArgv).concat(args);
          proc = childProcess.spawn(process2.execPath, args, { stdio: "inherit" });
        }
        if (!proc.killed) {
          const signals = ["SIGUSR1", "SIGUSR2", "SIGTERM", "SIGINT", "SIGHUP"];
          signals.forEach((signal) => {
            process2.on(signal, () => {
              if (proc.killed === false && proc.exitCode === null) {
                proc.kill(signal);
              }
            });
          });
        }
        const exitCallback = this._exitCallback;
        proc.on("close", (code) => {
          code = code ?? 1;
          if (!exitCallback) {
            process2.exit(code);
          } else {
            exitCallback(
              new CommanderError2(
                code,
                "commander.executeSubCommandAsync",
                "(close)"
              )
            );
          }
        });
        proc.on("error", (err) => {
          if (err.code === "ENOENT") {
            this._checkForMissingExecutable(
              executableFile,
              executableDir,
              subcommand._name
            );
          } else if (err.code === "EACCES") {
            throw new Error(`'${executableFile}' not executable`);
          }
          if (!exitCallback) {
            process2.exit(1);
          } else {
            const wrappedError = new CommanderError2(
              1,
              "commander.executeSubCommandAsync",
              "(error)"
            );
            wrappedError.nestedError = err;
            exitCallback(wrappedError);
          }
        });
        this.runningCommand = proc;
      }
      /**
       * @private
       */
      _dispatchSubcommand(commandName, operands, unknown) {
        const subCommand = this._findCommand(commandName);
        if (!subCommand) this.help({ error: true });
        subCommand._prepareForParse();
        let promiseChain;
        promiseChain = this._chainOrCallSubCommandHook(
          promiseChain,
          subCommand,
          "preSubcommand"
        );
        promiseChain = this._chainOrCall(promiseChain, () => {
          if (subCommand._executableHandler) {
            this._executeSubCommand(subCommand, operands.concat(unknown));
          } else {
            return subCommand._parseCommand(operands, unknown);
          }
        });
        return promiseChain;
      }
      /**
       * Invoke help directly if possible, or dispatch if necessary.
       * e.g. help foo
       *
       * @private
       */
      _dispatchHelpCommand(subcommandName) {
        if (!subcommandName) {
          this.help();
        }
        const subCommand = this._findCommand(subcommandName);
        if (subCommand && !subCommand._executableHandler) {
          subCommand.help();
        }
        return this._dispatchSubcommand(
          subcommandName,
          [],
          [this._getHelpOption()?.long ?? this._getHelpOption()?.short ?? "--help"]
        );
      }
      /**
       * Check this.args against expected this.registeredArguments.
       *
       * @private
       */
      _checkNumberOfArguments() {
        this.registeredArguments.forEach((arg, i) => {
          if (arg.required && this.args[i] == null) {
            this.missingArgument(arg.name());
          }
        });
        if (this.registeredArguments.length > 0 && this.registeredArguments[this.registeredArguments.length - 1].variadic) {
          return;
        }
        if (this.args.length > this.registeredArguments.length) {
          this._excessArguments(this.args);
        }
      }
      /**
       * Process this.args using this.registeredArguments and save as this.processedArgs!
       *
       * @private
       */
      _processArguments() {
        const myParseArg = /* @__PURE__ */ __name((argument, value, previous) => {
          let parsedValue = value;
          if (value !== null && argument.parseArg) {
            const invalidValueMessage = `error: command-argument value '${value}' is invalid for argument '${argument.name()}'.`;
            parsedValue = this._callParseArg(
              argument,
              value,
              previous,
              invalidValueMessage
            );
          }
          return parsedValue;
        }, "myParseArg");
        this._checkNumberOfArguments();
        const processedArgs = [];
        this.registeredArguments.forEach((declaredArg, index) => {
          let value = declaredArg.defaultValue;
          if (declaredArg.variadic) {
            if (index < this.args.length) {
              value = this.args.slice(index);
              if (declaredArg.parseArg) {
                value = value.reduce((processed, v) => {
                  return myParseArg(declaredArg, v, processed);
                }, declaredArg.defaultValue);
              }
            } else if (value === void 0) {
              value = [];
            }
          } else if (index < this.args.length) {
            value = this.args[index];
            if (declaredArg.parseArg) {
              value = myParseArg(declaredArg, value, declaredArg.defaultValue);
            }
          }
          processedArgs[index] = value;
        });
        this.processedArgs = processedArgs;
      }
      /**
       * Once we have a promise we chain, but call synchronously until then.
       *
       * @param {(Promise|undefined)} promise
       * @param {Function} fn
       * @return {(Promise|undefined)}
       * @private
       */
      _chainOrCall(promise, fn) {
        if (promise?.then && typeof promise.then === "function") {
          return promise.then(() => fn());
        }
        return fn();
      }
      /**
       *
       * @param {(Promise|undefined)} promise
       * @param {string} event
       * @return {(Promise|undefined)}
       * @private
       */
      _chainOrCallHooks(promise, event) {
        let result = promise;
        const hooks = [];
        this._getCommandAndAncestors().reverse().filter((cmd) => cmd._lifeCycleHooks[event] !== void 0).forEach((hookedCommand) => {
          hookedCommand._lifeCycleHooks[event].forEach((callback) => {
            hooks.push({ hookedCommand, callback });
          });
        });
        if (event === "postAction") {
          hooks.reverse();
        }
        hooks.forEach((hookDetail) => {
          result = this._chainOrCall(result, () => {
            return hookDetail.callback(hookDetail.hookedCommand, this);
          });
        });
        return result;
      }
      /**
       *
       * @param {(Promise|undefined)} promise
       * @param {Command} subCommand
       * @param {string} event
       * @return {(Promise|undefined)}
       * @private
       */
      _chainOrCallSubCommandHook(promise, subCommand, event) {
        let result = promise;
        if (this._lifeCycleHooks[event] !== void 0) {
          this._lifeCycleHooks[event].forEach((hook) => {
            result = this._chainOrCall(result, () => {
              return hook(this, subCommand);
            });
          });
        }
        return result;
      }
      /**
       * Process arguments in context of this command.
       * Returns action result, in case it is a promise.
       *
       * @private
       */
      _parseCommand(operands, unknown) {
        const parsed = this.parseOptions(unknown);
        this._parseOptionsEnv();
        this._parseOptionsImplied();
        operands = operands.concat(parsed.operands);
        unknown = parsed.unknown;
        this.args = operands.concat(unknown);
        if (operands && this._findCommand(operands[0])) {
          return this._dispatchSubcommand(operands[0], operands.slice(1), unknown);
        }
        if (this._getHelpCommand() && operands[0] === this._getHelpCommand().name()) {
          return this._dispatchHelpCommand(operands[1]);
        }
        if (this._defaultCommandName) {
          this._outputHelpIfRequested(unknown);
          return this._dispatchSubcommand(
            this._defaultCommandName,
            operands,
            unknown
          );
        }
        if (this.commands.length && this.args.length === 0 && !this._actionHandler && !this._defaultCommandName) {
          this.help({ error: true });
        }
        this._outputHelpIfRequested(parsed.unknown);
        this._checkForMissingMandatoryOptions();
        this._checkForConflictingOptions();
        const checkForUnknownOptions = /* @__PURE__ */ __name(() => {
          if (parsed.unknown.length > 0) {
            this.unknownOption(parsed.unknown[0]);
          }
        }, "checkForUnknownOptions");
        const commandEvent = `command:${this.name()}`;
        if (this._actionHandler) {
          checkForUnknownOptions();
          this._processArguments();
          let promiseChain;
          promiseChain = this._chainOrCallHooks(promiseChain, "preAction");
          promiseChain = this._chainOrCall(
            promiseChain,
            () => this._actionHandler(this.processedArgs)
          );
          if (this.parent) {
            promiseChain = this._chainOrCall(promiseChain, () => {
              this.parent.emit(commandEvent, operands, unknown);
            });
          }
          promiseChain = this._chainOrCallHooks(promiseChain, "postAction");
          return promiseChain;
        }
        if (this.parent?.listenerCount(commandEvent)) {
          checkForUnknownOptions();
          this._processArguments();
          this.parent.emit(commandEvent, operands, unknown);
        } else if (operands.length) {
          if (this._findCommand("*")) {
            return this._dispatchSubcommand("*", operands, unknown);
          }
          if (this.listenerCount("command:*")) {
            this.emit("command:*", operands, unknown);
          } else if (this.commands.length) {
            this.unknownCommand();
          } else {
            checkForUnknownOptions();
            this._processArguments();
          }
        } else if (this.commands.length) {
          checkForUnknownOptions();
          this.help({ error: true });
        } else {
          checkForUnknownOptions();
          this._processArguments();
        }
      }
      /**
       * Find matching command.
       *
       * @private
       * @return {Command | undefined}
       */
      _findCommand(name) {
        if (!name) return void 0;
        return this.commands.find(
          (cmd) => cmd._name === name || cmd._aliases.includes(name)
        );
      }
      /**
       * Return an option matching `arg` if any.
       *
       * @param {string} arg
       * @return {Option}
       * @package
       */
      _findOption(arg) {
        return this.options.find((option) => option.is(arg));
      }
      /**
       * Display an error message if a mandatory option does not have a value.
       * Called after checking for help flags in leaf subcommand.
       *
       * @private
       */
      _checkForMissingMandatoryOptions() {
        this._getCommandAndAncestors().forEach((cmd) => {
          cmd.options.forEach((anOption) => {
            if (anOption.mandatory && cmd.getOptionValue(anOption.attributeName()) === void 0) {
              cmd.missingMandatoryOptionValue(anOption);
            }
          });
        });
      }
      /**
       * Display an error message if conflicting options are used together in this.
       *
       * @private
       */
      _checkForConflictingLocalOptions() {
        const definedNonDefaultOptions = this.options.filter((option) => {
          const optionKey = option.attributeName();
          if (this.getOptionValue(optionKey) === void 0) {
            return false;
          }
          return this.getOptionValueSource(optionKey) !== "default";
        });
        const optionsWithConflicting = definedNonDefaultOptions.filter(
          (option) => option.conflictsWith.length > 0
        );
        optionsWithConflicting.forEach((option) => {
          const conflictingAndDefined = definedNonDefaultOptions.find(
            (defined) => option.conflictsWith.includes(defined.attributeName())
          );
          if (conflictingAndDefined) {
            this._conflictingOption(option, conflictingAndDefined);
          }
        });
      }
      /**
       * Display an error message if conflicting options are used together.
       * Called after checking for help flags in leaf subcommand.
       *
       * @private
       */
      _checkForConflictingOptions() {
        this._getCommandAndAncestors().forEach((cmd) => {
          cmd._checkForConflictingLocalOptions();
        });
      }
      /**
       * Parse options from `argv` removing known options,
       * and return argv split into operands and unknown arguments.
       *
       * Side effects: modifies command by storing options. Does not reset state if called again.
       *
       * Examples:
       *
       *     argv => operands, unknown
       *     --known kkk op => [op], []
       *     op --known kkk => [op], []
       *     sub --unknown uuu op => [sub], [--unknown uuu op]
       *     sub -- --unknown uuu op => [sub --unknown uuu op], []
       *
       * @param {string[]} args
       * @return {{operands: string[], unknown: string[]}}
       */
      parseOptions(args) {
        const operands = [];
        const unknown = [];
        let dest = operands;
        function maybeOption(arg) {
          return arg.length > 1 && arg[0] === "-";
        }
        __name(maybeOption, "maybeOption");
        const negativeNumberArg = /* @__PURE__ */ __name((arg) => {
          if (!/^-(\d+|\d*\.\d+)(e[+-]?\d+)?$/.test(arg)) return false;
          return !this._getCommandAndAncestors().some(
            (cmd) => cmd.options.map((opt) => opt.short).some((short) => /^-\d$/.test(short))
          );
        }, "negativeNumberArg");
        let activeVariadicOption = null;
        let activeGroup = null;
        let i = 0;
        while (i < args.length || activeGroup) {
          const arg = activeGroup ?? args[i++];
          activeGroup = null;
          if (arg === "--") {
            if (dest === unknown) dest.push(arg);
            dest.push(...args.slice(i));
            break;
          }
          if (activeVariadicOption && (!maybeOption(arg) || negativeNumberArg(arg))) {
            this.emit(`option:${activeVariadicOption.name()}`, arg);
            continue;
          }
          activeVariadicOption = null;
          if (maybeOption(arg)) {
            const option = this._findOption(arg);
            if (option) {
              if (option.required) {
                const value = args[i++];
                if (value === void 0) this.optionMissingArgument(option);
                this.emit(`option:${option.name()}`, value);
              } else if (option.optional) {
                let value = null;
                if (i < args.length && (!maybeOption(args[i]) || negativeNumberArg(args[i]))) {
                  value = args[i++];
                }
                this.emit(`option:${option.name()}`, value);
              } else {
                this.emit(`option:${option.name()}`);
              }
              activeVariadicOption = option.variadic ? option : null;
              continue;
            }
          }
          if (arg.length > 2 && arg[0] === "-" && arg[1] !== "-") {
            const option = this._findOption(`-${arg[1]}`);
            if (option) {
              if (option.required || option.optional && this._combineFlagAndOptionalValue) {
                this.emit(`option:${option.name()}`, arg.slice(2));
              } else {
                this.emit(`option:${option.name()}`);
                activeGroup = `-${arg.slice(2)}`;
              }
              continue;
            }
          }
          if (/^--[^=]+=/.test(arg)) {
            const index = arg.indexOf("=");
            const option = this._findOption(arg.slice(0, index));
            if (option && (option.required || option.optional)) {
              this.emit(`option:${option.name()}`, arg.slice(index + 1));
              continue;
            }
          }
          if (dest === operands && maybeOption(arg) && !(this.commands.length === 0 && negativeNumberArg(arg))) {
            dest = unknown;
          }
          if ((this._enablePositionalOptions || this._passThroughOptions) && operands.length === 0 && unknown.length === 0) {
            if (this._findCommand(arg)) {
              operands.push(arg);
              unknown.push(...args.slice(i));
              break;
            } else if (this._getHelpCommand() && arg === this._getHelpCommand().name()) {
              operands.push(arg, ...args.slice(i));
              break;
            } else if (this._defaultCommandName) {
              unknown.push(arg, ...args.slice(i));
              break;
            }
          }
          if (this._passThroughOptions) {
            dest.push(arg, ...args.slice(i));
            break;
          }
          dest.push(arg);
        }
        return { operands, unknown };
      }
      /**
       * Return an object containing local option values as key-value pairs.
       *
       * @return {object}
       */
      opts() {
        if (this._storeOptionsAsProperties) {
          const result = {};
          const len = this.options.length;
          for (let i = 0; i < len; i++) {
            const key = this.options[i].attributeName();
            result[key] = key === this._versionOptionName ? this._version : this[key];
          }
          return result;
        }
        return this._optionValues;
      }
      /**
       * Return an object containing merged local and global option values as key-value pairs.
       *
       * @return {object}
       */
      optsWithGlobals() {
        return this._getCommandAndAncestors().reduce(
          (combinedOptions, cmd) => Object.assign(combinedOptions, cmd.opts()),
          {}
        );
      }
      /**
       * Display error message and exit (or call exitOverride).
       *
       * @param {string} message
       * @param {object} [errorOptions]
       * @param {string} [errorOptions.code] - an id string representing the error
       * @param {number} [errorOptions.exitCode] - used with process.exit
       */
      error(message, errorOptions) {
        this._outputConfiguration.outputError(
          `${message}
`,
          this._outputConfiguration.writeErr
        );
        if (typeof this._showHelpAfterError === "string") {
          this._outputConfiguration.writeErr(`${this._showHelpAfterError}
`);
        } else if (this._showHelpAfterError) {
          this._outputConfiguration.writeErr("\n");
          this.outputHelp({ error: true });
        }
        const config = errorOptions || {};
        const exitCode = config.exitCode || 1;
        const code = config.code || "commander.error";
        this._exit(exitCode, code, message);
      }
      /**
       * Apply any option related environment variables, if option does
       * not have a value from cli or client code.
       *
       * @private
       */
      _parseOptionsEnv() {
        this.options.forEach((option) => {
          if (option.envVar && option.envVar in process2.env) {
            const optionKey = option.attributeName();
            if (this.getOptionValue(optionKey) === void 0 || ["default", "config", "env"].includes(
              this.getOptionValueSource(optionKey)
            )) {
              if (option.required || option.optional) {
                this.emit(`optionEnv:${option.name()}`, process2.env[option.envVar]);
              } else {
                this.emit(`optionEnv:${option.name()}`);
              }
            }
          }
        });
      }
      /**
       * Apply any implied option values, if option is undefined or default value.
       *
       * @private
       */
      _parseOptionsImplied() {
        const dualHelper = new DualOptions(this.options);
        const hasCustomOptionValue = /* @__PURE__ */ __name((optionKey) => {
          return this.getOptionValue(optionKey) !== void 0 && !["default", "implied"].includes(this.getOptionValueSource(optionKey));
        }, "hasCustomOptionValue");
        this.options.filter(
          (option) => option.implied !== void 0 && hasCustomOptionValue(option.attributeName()) && dualHelper.valueFromOption(
            this.getOptionValue(option.attributeName()),
            option
          )
        ).forEach((option) => {
          Object.keys(option.implied).filter((impliedKey) => !hasCustomOptionValue(impliedKey)).forEach((impliedKey) => {
            this.setOptionValueWithSource(
              impliedKey,
              option.implied[impliedKey],
              "implied"
            );
          });
        });
      }
      /**
       * Argument `name` is missing.
       *
       * @param {string} name
       * @private
       */
      missingArgument(name) {
        const message = `error: missing required argument '${name}'`;
        this.error(message, { code: "commander.missingArgument" });
      }
      /**
       * `Option` is missing an argument.
       *
       * @param {Option} option
       * @private
       */
      optionMissingArgument(option) {
        const message = `error: option '${option.flags}' argument missing`;
        this.error(message, { code: "commander.optionMissingArgument" });
      }
      /**
       * `Option` does not have a value, and is a mandatory option.
       *
       * @param {Option} option
       * @private
       */
      missingMandatoryOptionValue(option) {
        const message = `error: required option '${option.flags}' not specified`;
        this.error(message, { code: "commander.missingMandatoryOptionValue" });
      }
      /**
       * `Option` conflicts with another option.
       *
       * @param {Option} option
       * @param {Option} conflictingOption
       * @private
       */
      _conflictingOption(option, conflictingOption) {
        const findBestOptionFromValue = /* @__PURE__ */ __name((option2) => {
          const optionKey = option2.attributeName();
          const optionValue = this.getOptionValue(optionKey);
          const negativeOption = this.options.find(
            (target) => target.negate && optionKey === target.attributeName()
          );
          const positiveOption = this.options.find(
            (target) => !target.negate && optionKey === target.attributeName()
          );
          if (negativeOption && (negativeOption.presetArg === void 0 && optionValue === false || negativeOption.presetArg !== void 0 && optionValue === negativeOption.presetArg)) {
            return negativeOption;
          }
          return positiveOption || option2;
        }, "findBestOptionFromValue");
        const getErrorMessage = /* @__PURE__ */ __name((option2) => {
          const bestOption = findBestOptionFromValue(option2);
          const optionKey = bestOption.attributeName();
          const source = this.getOptionValueSource(optionKey);
          if (source === "env") {
            return `environment variable '${bestOption.envVar}'`;
          }
          return `option '${bestOption.flags}'`;
        }, "getErrorMessage");
        const message = `error: ${getErrorMessage(option)} cannot be used with ${getErrorMessage(conflictingOption)}`;
        this.error(message, { code: "commander.conflictingOption" });
      }
      /**
       * Unknown option `flag`.
       *
       * @param {string} flag
       * @private
       */
      unknownOption(flag) {
        if (this._allowUnknownOption) return;
        let suggestion = "";
        if (flag.startsWith("--") && this._showSuggestionAfterError) {
          let candidateFlags = [];
          let command = this;
          do {
            const moreFlags = command.createHelp().visibleOptions(command).filter((option) => option.long).map((option) => option.long);
            candidateFlags = candidateFlags.concat(moreFlags);
            command = command.parent;
          } while (command && !command._enablePositionalOptions);
          suggestion = suggestSimilar(flag, candidateFlags);
        }
        const message = `error: unknown option '${flag}'${suggestion}`;
        this.error(message, { code: "commander.unknownOption" });
      }
      /**
       * Excess arguments, more than expected.
       *
       * @param {string[]} receivedArgs
       * @private
       */
      _excessArguments(receivedArgs) {
        if (this._allowExcessArguments) return;
        const expected = this.registeredArguments.length;
        const s = expected === 1 ? "" : "s";
        const forSubcommand = this.parent ? ` for '${this.name()}'` : "";
        const message = `error: too many arguments${forSubcommand}. Expected ${expected} argument${s} but got ${receivedArgs.length}.`;
        this.error(message, { code: "commander.excessArguments" });
      }
      /**
       * Unknown command.
       *
       * @private
       */
      unknownCommand() {
        const unknownName = this.args[0];
        let suggestion = "";
        if (this._showSuggestionAfterError) {
          const candidateNames = [];
          this.createHelp().visibleCommands(this).forEach((command) => {
            candidateNames.push(command.name());
            if (command.alias()) candidateNames.push(command.alias());
          });
          suggestion = suggestSimilar(unknownName, candidateNames);
        }
        const message = `error: unknown command '${unknownName}'${suggestion}`;
        this.error(message, { code: "commander.unknownCommand" });
      }
      /**
       * Get or set the program version.
       *
       * This method auto-registers the "-V, --version" option which will print the version number.
       *
       * You can optionally supply the flags and description to override the defaults.
       *
       * @param {string} [str]
       * @param {string} [flags]
       * @param {string} [description]
       * @return {(this | string | undefined)} `this` command for chaining, or version string if no arguments
       */
      version(str, flags, description) {
        if (str === void 0) return this._version;
        this._version = str;
        flags = flags || "-V, --version";
        description = description || "output the version number";
        const versionOption = this.createOption(flags, description);
        this._versionOptionName = versionOption.attributeName();
        this._registerOption(versionOption);
        this.on("option:" + versionOption.name(), () => {
          this._outputConfiguration.writeOut(`${str}
`);
          this._exit(0, "commander.version", str);
        });
        return this;
      }
      /**
       * Set the description.
       *
       * @param {string} [str]
       * @param {object} [argsDescription]
       * @return {(string|Command)}
       */
      description(str, argsDescription) {
        if (str === void 0 && argsDescription === void 0)
          return this._description;
        this._description = str;
        if (argsDescription) {
          this._argsDescription = argsDescription;
        }
        return this;
      }
      /**
       * Set the summary. Used when listed as subcommand of parent.
       *
       * @param {string} [str]
       * @return {(string|Command)}
       */
      summary(str) {
        if (str === void 0) return this._summary;
        this._summary = str;
        return this;
      }
      /**
       * Set an alias for the command.
       *
       * You may call more than once to add multiple aliases. Only the first alias is shown in the auto-generated help.
       *
       * @param {string} [alias]
       * @return {(string|Command)}
       */
      alias(alias) {
        if (alias === void 0) return this._aliases[0];
        let command = this;
        if (this.commands.length !== 0 && this.commands[this.commands.length - 1]._executableHandler) {
          command = this.commands[this.commands.length - 1];
        }
        if (alias === command._name)
          throw new Error("Command alias can't be the same as its name");
        const matchingCommand = this.parent?._findCommand(alias);
        if (matchingCommand) {
          const existingCmd = [matchingCommand.name()].concat(matchingCommand.aliases()).join("|");
          throw new Error(
            `cannot add alias '${alias}' to command '${this.name()}' as already have command '${existingCmd}'`
          );
        }
        command._aliases.push(alias);
        return this;
      }
      /**
       * Set aliases for the command.
       *
       * Only the first alias is shown in the auto-generated help.
       *
       * @param {string[]} [aliases]
       * @return {(string[]|Command)}
       */
      aliases(aliases) {
        if (aliases === void 0) return this._aliases;
        aliases.forEach((alias) => this.alias(alias));
        return this;
      }
      /**
       * Set / get the command usage `str`.
       *
       * @param {string} [str]
       * @return {(string|Command)}
       */
      usage(str) {
        if (str === void 0) {
          if (this._usage) return this._usage;
          const args = this.registeredArguments.map((arg) => {
            return humanReadableArgName(arg);
          });
          return [].concat(
            this.options.length || this._helpOption !== null ? "[options]" : [],
            this.commands.length ? "[command]" : [],
            this.registeredArguments.length ? args : []
          ).join(" ");
        }
        this._usage = str;
        return this;
      }
      /**
       * Get or set the name of the command.
       *
       * @param {string} [str]
       * @return {(string|Command)}
       */
      name(str) {
        if (str === void 0) return this._name;
        this._name = str;
        return this;
      }
      /**
       * Set/get the help group heading for this subcommand in parent command's help.
       *
       * @param {string} [heading]
       * @return {Command | string}
       */
      helpGroup(heading) {
        if (heading === void 0) return this._helpGroupHeading ?? "";
        this._helpGroupHeading = heading;
        return this;
      }
      /**
       * Set/get the default help group heading for subcommands added to this command.
       * (This does not override a group set directly on the subcommand using .helpGroup().)
       *
       * @example
       * program.commandsGroup('Development Commands:);
       * program.command('watch')...
       * program.command('lint')...
       * ...
       *
       * @param {string} [heading]
       * @returns {Command | string}
       */
      commandsGroup(heading) {
        if (heading === void 0) return this._defaultCommandGroup ?? "";
        this._defaultCommandGroup = heading;
        return this;
      }
      /**
       * Set/get the default help group heading for options added to this command.
       * (This does not override a group set directly on the option using .helpGroup().)
       *
       * @example
       * program
       *   .optionsGroup('Development Options:')
       *   .option('-d, --debug', 'output extra debugging')
       *   .option('-p, --profile', 'output profiling information')
       *
       * @param {string} [heading]
       * @returns {Command | string}
       */
      optionsGroup(heading) {
        if (heading === void 0) return this._defaultOptionGroup ?? "";
        this._defaultOptionGroup = heading;
        return this;
      }
      /**
       * @param {Option} option
       * @private
       */
      _initOptionGroup(option) {
        if (this._defaultOptionGroup && !option.helpGroupHeading)
          option.helpGroup(this._defaultOptionGroup);
      }
      /**
       * @param {Command} cmd
       * @private
       */
      _initCommandGroup(cmd) {
        if (this._defaultCommandGroup && !cmd.helpGroup())
          cmd.helpGroup(this._defaultCommandGroup);
      }
      /**
       * Set the name of the command from script filename, such as process.argv[1],
       * or require.main.filename, or __filename.
       *
       * (Used internally and public although not documented in README.)
       *
       * @example
       * program.nameFromFilename(require.main.filename);
       *
       * @param {string} filename
       * @return {Command}
       */
      nameFromFilename(filename) {
        this._name = path.basename(filename, path.extname(filename));
        return this;
      }
      /**
       * Get or set the directory for searching for executable subcommands of this command.
       *
       * @example
       * program.executableDir(__dirname);
       * // or
       * program.executableDir('subcommands');
       *
       * @param {string} [path]
       * @return {(string|null|Command)}
       */
      executableDir(path2) {
        if (path2 === void 0) return this._executableDir;
        this._executableDir = path2;
        return this;
      }
      /**
       * Return program help documentation.
       *
       * @param {{ error: boolean }} [contextOptions] - pass {error:true} to wrap for stderr instead of stdout
       * @return {string}
       */
      helpInformation(contextOptions) {
        const helper = this.createHelp();
        const context = this._getOutputContext(contextOptions);
        helper.prepareContext({
          error: context.error,
          helpWidth: context.helpWidth,
          outputHasColors: context.hasColors
        });
        const text = helper.formatHelp(this, helper);
        if (context.hasColors) return text;
        return this._outputConfiguration.stripColor(text);
      }
      /**
       * @typedef HelpContext
       * @type {object}
       * @property {boolean} error
       * @property {number} helpWidth
       * @property {boolean} hasColors
       * @property {function} write - includes stripColor if needed
       *
       * @returns {HelpContext}
       * @private
       */
      _getOutputContext(contextOptions) {
        contextOptions = contextOptions || {};
        const error = !!contextOptions.error;
        let baseWrite;
        let hasColors;
        let helpWidth;
        if (error) {
          baseWrite = /* @__PURE__ */ __name((str) => this._outputConfiguration.writeErr(str), "baseWrite");
          hasColors = this._outputConfiguration.getErrHasColors();
          helpWidth = this._outputConfiguration.getErrHelpWidth();
        } else {
          baseWrite = /* @__PURE__ */ __name((str) => this._outputConfiguration.writeOut(str), "baseWrite");
          hasColors = this._outputConfiguration.getOutHasColors();
          helpWidth = this._outputConfiguration.getOutHelpWidth();
        }
        const write = /* @__PURE__ */ __name((str) => {
          if (!hasColors) str = this._outputConfiguration.stripColor(str);
          return baseWrite(str);
        }, "write");
        return { error, write, hasColors, helpWidth };
      }
      /**
       * Output help information for this command.
       *
       * Outputs built-in help, and custom text added using `.addHelpText()`.
       *
       * @param {{ error: boolean } | Function} [contextOptions] - pass {error:true} to write to stderr instead of stdout
       */
      outputHelp(contextOptions) {
        let deprecatedCallback;
        if (typeof contextOptions === "function") {
          deprecatedCallback = contextOptions;
          contextOptions = void 0;
        }
        const outputContext = this._getOutputContext(contextOptions);
        const eventContext = {
          error: outputContext.error,
          write: outputContext.write,
          command: this
        };
        this._getCommandAndAncestors().reverse().forEach((command) => command.emit("beforeAllHelp", eventContext));
        this.emit("beforeHelp", eventContext);
        let helpInformation = this.helpInformation({ error: outputContext.error });
        if (deprecatedCallback) {
          helpInformation = deprecatedCallback(helpInformation);
          if (typeof helpInformation !== "string" && !Buffer.isBuffer(helpInformation)) {
            throw new Error("outputHelp callback must return a string or a Buffer");
          }
        }
        outputContext.write(helpInformation);
        if (this._getHelpOption()?.long) {
          this.emit(this._getHelpOption().long);
        }
        this.emit("afterHelp", eventContext);
        this._getCommandAndAncestors().forEach(
          (command) => command.emit("afterAllHelp", eventContext)
        );
      }
      /**
       * You can pass in flags and a description to customise the built-in help option.
       * Pass in false to disable the built-in help option.
       *
       * @example
       * program.helpOption('-?, --help' 'show help'); // customise
       * program.helpOption(false); // disable
       *
       * @param {(string | boolean)} flags
       * @param {string} [description]
       * @return {Command} `this` command for chaining
       */
      helpOption(flags, description) {
        if (typeof flags === "boolean") {
          if (flags) {
            if (this._helpOption === null) this._helpOption = void 0;
            if (this._defaultOptionGroup) {
              this._initOptionGroup(this._getHelpOption());
            }
          } else {
            this._helpOption = null;
          }
          return this;
        }
        this._helpOption = this.createOption(
          flags ?? "-h, --help",
          description ?? "display help for command"
        );
        if (flags || description) this._initOptionGroup(this._helpOption);
        return this;
      }
      /**
       * Lazy create help option.
       * Returns null if has been disabled with .helpOption(false).
       *
       * @returns {(Option | null)} the help option
       * @package
       */
      _getHelpOption() {
        if (this._helpOption === void 0) {
          this.helpOption(void 0, void 0);
        }
        return this._helpOption;
      }
      /**
       * Supply your own option to use for the built-in help option.
       * This is an alternative to using helpOption() to customise the flags and description etc.
       *
       * @param {Option} option
       * @return {Command} `this` command for chaining
       */
      addHelpOption(option) {
        this._helpOption = option;
        this._initOptionGroup(option);
        return this;
      }
      /**
       * Output help information and exit.
       *
       * Outputs built-in help, and custom text added using `.addHelpText()`.
       *
       * @param {{ error: boolean }} [contextOptions] - pass {error:true} to write to stderr instead of stdout
       */
      help(contextOptions) {
        this.outputHelp(contextOptions);
        let exitCode = Number(process2.exitCode ?? 0);
        if (exitCode === 0 && contextOptions && typeof contextOptions !== "function" && contextOptions.error) {
          exitCode = 1;
        }
        this._exit(exitCode, "commander.help", "(outputHelp)");
      }
      /**
       * // Do a little typing to coordinate emit and listener for the help text events.
       * @typedef HelpTextEventContext
       * @type {object}
       * @property {boolean} error
       * @property {Command} command
       * @property {function} write
       */
      /**
       * Add additional text to be displayed with the built-in help.
       *
       * Position is 'before' or 'after' to affect just this command,
       * and 'beforeAll' or 'afterAll' to affect this command and all its subcommands.
       *
       * @param {string} position - before or after built-in help
       * @param {(string | Function)} text - string to add, or a function returning a string
       * @return {Command} `this` command for chaining
       */
      addHelpText(position, text) {
        const allowedValues = ["beforeAll", "before", "after", "afterAll"];
        if (!allowedValues.includes(position)) {
          throw new Error(`Unexpected value for position to addHelpText.
Expecting one of '${allowedValues.join("', '")}'`);
        }
        const helpEvent = `${position}Help`;
        this.on(helpEvent, (context) => {
          let helpStr;
          if (typeof text === "function") {
            helpStr = text({ error: context.error, command: context.command });
          } else {
            helpStr = text;
          }
          if (helpStr) {
            context.write(`${helpStr}
`);
          }
        });
        return this;
      }
      /**
       * Output help information if help flags specified
       *
       * @param {Array} args - array of options to search for help flags
       * @private
       */
      _outputHelpIfRequested(args) {
        const helpOption = this._getHelpOption();
        const helpRequested = helpOption && args.find((arg) => helpOption.is(arg));
        if (helpRequested) {
          this.outputHelp();
          this._exit(0, "commander.helpDisplayed", "(outputHelp)");
        }
      }
    };
    function incrementNodeInspectorPort(args) {
      return args.map((arg) => {
        if (!arg.startsWith("--inspect")) {
          return arg;
        }
        let debugOption;
        let debugHost = "127.0.0.1";
        let debugPort = "9229";
        let match;
        if ((match = arg.match(/^(--inspect(-brk)?)$/)) !== null) {
          debugOption = match[1];
        } else if ((match = arg.match(/^(--inspect(-brk|-port)?)=([^:]+)$/)) !== null) {
          debugOption = match[1];
          if (/^\d+$/.test(match[3])) {
            debugPort = match[3];
          } else {
            debugHost = match[3];
          }
        } else if ((match = arg.match(/^(--inspect(-brk|-port)?)=([^:]+):(\d+)$/)) !== null) {
          debugOption = match[1];
          debugHost = match[3];
          debugPort = match[4];
        }
        if (debugOption && debugPort !== "0") {
          return `${debugOption}=${debugHost}:${parseInt(debugPort) + 1}`;
        }
        return arg;
      });
    }
    __name(incrementNodeInspectorPort, "incrementNodeInspectorPort");
    function useColor() {
      if (process2.env.NO_COLOR || process2.env.FORCE_COLOR === "0" || process2.env.FORCE_COLOR === "false")
        return false;
      if (process2.env.FORCE_COLOR || process2.env.CLICOLOR_FORCE !== void 0)
        return true;
      return void 0;
    }
    __name(useColor, "useColor");
    exports2.Command = Command2;
    exports2.useColor = useColor;
  }
});

// ../infrastructure/node_modules/commander/index.js
var require_commander = __commonJS({
  "../infrastructure/node_modules/commander/index.js"(exports2) {
    var { Argument: Argument2 } = require_argument();
    var { Command: Command2 } = require_command();
    var { CommanderError: CommanderError2, InvalidArgumentError: InvalidArgumentError2 } = require_error();
    var { Help: Help2 } = require_help();
    var { Option: Option2 } = require_option();
    exports2.program = new Command2();
    exports2.createCommand = (name) => new Command2(name);
    exports2.createOption = (flags, description) => new Option2(flags, description);
    exports2.createArgument = (name, description) => new Argument2(name, description);
    exports2.Command = Command2;
    exports2.Option = Option2;
    exports2.Argument = Argument2;
    exports2.Help = Help2;
    exports2.CommanderError = CommanderError2;
    exports2.InvalidArgumentError = InvalidArgumentError2;
    exports2.InvalidOptionArgumentError = InvalidArgumentError2;
  }
});

// ../infrastructure/node_modules/commander/esm.mjs
var import_index = __toESM(require_commander(), 1);
var {
  program,
  createCommand,
  createArgument,
  createOption,
  CommanderError,
  InvalidArgumentError,
  InvalidOptionArgumentError,
  // deprecated old name
  Command,
  Argument,
  Option,
  Help
} = import_index.default;

// scripts/cc/lib/client.ts
var import_node_fs = require("node:fs");
var import_node_os = require("node:os");
var import_node_path = require("node:path");
var DEFAULT_CC_API_KEY_SECRET_FILE = "/run/secrets/cc-api-key";
var READONLY_KEY_ENV = "COMMAND_CENTER_READONLY_API_KEY";
var READONLY_WRITE_MESSAGE = "read-only key: writes not allowed";
var ApiError = class extends Error {
  constructor(status, body) {
    super(`API ${status}: ${body}`);
    this.status = status;
    this.body = body;
    this.name = "ApiError";
  }
  status;
  body;
  static {
    __name(this, "ApiError");
  }
};
var ReadOnlyKeyError = class extends Error {
  static {
    __name(this, "ReadOnlyKeyError");
  }
  constructor() {
    super(READONLY_WRITE_MESSAGE);
    this.name = "ReadOnlyKeyError";
  }
};
var CommandCenterClient = class {
  static {
    __name(this, "CommandCenterClient");
  }
  apiKey;
  baseUrl;
  timeout;
  readOnly;
  constructor(config) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.timeout = config.timeout ?? 3e4;
    this.readOnly = config.readOnly ?? false;
  }
  async request(method, path, body) {
    if (this.readOnly && method !== "GET") {
      throw new ReadOnlyKeyError();
    }
    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: body ? JSON.stringify(body) : void 0,
      signal: AbortSignal.timeout(this.timeout)
    });
    if (!response.ok) {
      const error = await response.text();
      throw new ApiError(response.status, error);
    }
    return response.json();
  }
  async get(path) {
    return this.request("GET", path);
  }
  async post(path, body) {
    return this.request("POST", path, body);
  }
  async patch(path, body) {
    return this.request("PATCH", path, body);
  }
};
function resolveApiKey(pathOverride) {
  const fromEnv = process.env.COMMAND_CENTER_API_KEY;
  if (fromEnv && fromEnv.trim() !== "") return fromEnv.trim();
  const secretPath = pathOverride ?? process.env.CC_API_KEY_SECRET_FILE ?? DEFAULT_CC_API_KEY_SECRET_FILE;
  try {
    const contents = (0, import_node_fs.readFileSync)(secretPath, "utf8").trim();
    if (contents !== "") return contents;
  } catch {
  }
  return null;
}
__name(resolveApiKey, "resolveApiKey");
function readDotenvKey(path = process.env.CC_DOTENV_FILE ?? (0, import_node_path.join)((0, import_node_os.homedir)(), ".claude", ".env")) {
  let text;
  try {
    text = (0, import_node_fs.readFileSync)(path, "utf8");
  } catch {
    return null;
  }
  for (const raw of text.split("\n")) {
    const m = raw.trim().match(/^(?:export\s+)?COMMAND_CENTER_API_KEY\s*=\s*(.*)$/);
    if (!m) continue;
    const value = m[1].trim().replace(/^(['"])(.*)\1$/, "$2").trim();
    if (value !== "") return value;
  }
  return null;
}
__name(readDotenvKey, "readDotenvKey");
function resolveClientKey(pathOverride) {
  const full = resolveApiKey(pathOverride) ?? readDotenvKey();
  if (full) return { apiKey: full, readOnly: false };
  const readOnly = process.env[READONLY_KEY_ENV];
  if (readOnly && readOnly.trim() !== "") return { apiKey: readOnly.trim(), readOnly: true };
  return null;
}
__name(resolveClientKey, "resolveClientKey");
function createClient(urlOverride) {
  const resolved = resolveClientKey();
  if (!resolved) {
    console.error("Error: COMMAND_CENTER_API_KEY environment variable not set.");
    console.error("Fix: export COMMAND_CENTER_API_KEY=your-key-here");
    console.error(`     (For read-only access, ${READONLY_KEY_ENV} also works.)`);
    console.error(
      `     (In Managed Agents sessions, mount the key as a file resource at ${DEFAULT_CC_API_KEY_SECRET_FILE}.)`
    );
    process.exit(1);
  }
  const baseUrl = urlOverride || process.env.COMMAND_CENTER_URL || "https://cc.gallanttiger.com";
  return new CommandCenterClient({ apiKey: resolved.apiKey, readOnly: resolved.readOnly, baseUrl });
}
__name(createClient, "createClient");

// scripts/cc/lib/envelope.ts
var isAgent = !process.stdout.isTTY;
function respond(command, result, nextActions = []) {
  if (isAgent) {
    console.log(JSON.stringify({ ok: true, command, result, next_actions: nextActions }));
  } else {
    return result;
  }
}
__name(respond, "respond");
function respondError(command, message, code, fix, nextActions = []) {
  if (isAgent) {
    console.log(JSON.stringify({ ok: false, command, error: { message, code }, fix, next_actions: nextActions }));
  } else {
    console.error(`Error: ${message}`);
    if (fix) console.error(`Fix: ${fix}`);
  }
  process.exit(1);
}
__name(respondError, "respondError");
function table(rows, columns) {
  if (isAgent) return;
  if (rows.length === 0) {
    console.log("  (none)");
    return;
  }
  const cols = columns || Object.keys(rows[0]);
  const widths = cols.map(
    (col) => Math.max(col.length, ...rows.map((r) => String(r[col] ?? "").length))
  );
  console.log(cols.map((c, i) => c.padEnd(widths[i])).join("  "));
  console.log(cols.map((_, i) => "\u2500".repeat(widths[i])).join("  "));
  for (const row of rows) {
    console.log(cols.map((c, i) => String(row[c] ?? "").padEnd(widths[i])).join("  "));
  }
}
__name(table, "table");

// scripts/cc/commands/work-items.ts
var UUID_LENGTH = 36;
var SNOOZE_TIME_ZONE = "America/Chicago";
function chicagoToday(now = /* @__PURE__ */ new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: SNOOZE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const get = /* @__PURE__ */ __name((type) => parts.find((p) => p.type === type)?.value ?? "", "get");
  return `${get("year")}-${get("month")}-${get("day")}`;
}
__name(chicagoToday, "chicagoToday");
function isValidSnoozeDate(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
__name(isValidSnoozeDate, "isValidSnoozeDate");
function parseSnoozeUntilFlag(raw, today = chicagoToday()) {
  const value = (raw ?? "").trim();
  if (!value) throw new Error("--until is required (YYYY-MM-DD)");
  if (!isValidSnoozeDate(value)) {
    throw new Error(`--until must be a real date written YYYY-MM-DD (got "${value}")`);
  }
  if (value <= today) {
    throw new Error(`--until must be after today (${today}, Chicago); got ${value}`);
  }
  return value;
}
__name(parseSnoozeUntilFlag, "parseSnoozeUntilFlag");
function isSnoozed(item) {
  const snooze = item.metadata?.snooze;
  return item.status === "deferred" && !!snooze && typeof snooze === "object" && !Array.isArray(snooze);
}
__name(isSnoozed, "isSnoozed");
function snoozeUntil(item) {
  if (!isSnoozed(item)) return null;
  const until = item.metadata.snooze.until;
  return isValidSnoozeDate(until) ? until : null;
}
__name(snoozeUntil, "snoozeUntil");
function isOverdueWake(item, today) {
  if (!isSnoozed(item)) return false;
  const until = snoozeUntil(item);
  return until === null || until <= today;
}
__name(isOverdueWake, "isOverdueWake");
function snoozeExpiryLabel(item) {
  const wait = item.metadata?.wait;
  if (wait?.deadline === true) return "deadline";
  const snooze = item.metadata?.snooze;
  const expires = snooze?.expires_on ?? wait?.expires_on;
  return isValidSnoozeDate(expires) ? expires : "-";
}
__name(snoozeExpiryLabel, "snoozeExpiryLabel");
function sortBySnoozeWake(items) {
  return items.filter(isSnoozed).sort((a, b) => (snoozeUntil(a) ?? "").localeCompare(snoozeUntil(b) ?? "") || a.id.localeCompare(b.id));
}
__name(sortBySnoozeWake, "sortBySnoozeWake");
function summarizeSnoozed(snoozedItems, today, truncated = false) {
  const snoozed = sortBySnoozeWake(snoozedItems);
  const overdue = snoozed.filter((i) => isOverdueWake(i, today));
  const upcoming = snoozed.map(snoozeUntil).filter((d) => d !== null && d > today);
  const next_wake = upcoming.length ? upcoming[0] : null;
  let line = snoozed.length === 0 ? "Snoozed: 0 items" : `Snoozed: ${snoozed.length} item${snoozed.length === 1 ? "" : "s"}, next wake ${next_wake ?? "none ahead"}`;
  if (overdue.length) {
    line += `. ${overdue.length} OVERDUE WAKE (date passed, wake job has not run): shown above`;
  }
  if (truncated) {
    line += `. WARNING: the API sent its ${SNOOZED_FETCH_LIMIT}-item maximum, so more snoozed items may exist than are listed. Overdue tripwires may be missing`;
  }
  return { count: snoozed.length, next_wake, overdue_count: overdue.length, checked: true, truncated, line };
}
__name(summarizeSnoozed, "summarizeSnoozed");
function snoozeCheckFailedSummary(reason) {
  return {
    count: 0,
    next_wake: null,
    overdue_count: 0,
    checked: false,
    truncated: false,
    line: `Snoozed: CHECK FAILED (${reason}). Overdue tripwires may be missing. Run \`cc wi list --snoozed\``
  };
}
__name(snoozeCheckFailedSummary, "snoozeCheckFailedSummary");
function mergeOverdueWakes(listItems, snoozedItems, today) {
  const overdue = sortBySnoozeWake(snoozedItems).filter((i) => isOverdueWake(i, today));
  if (overdue.length === 0) return listItems;
  const overdueIds = new Set(overdue.map((i) => i.id));
  return [
    ...overdue.map((i) => ({ ...i, overdue_wake: true })),
    ...listItems.filter((i) => !overdueIds.has(i.id))
  ];
}
__name(mergeOverdueWakes, "mergeOverdueWakes");
var SNOOZED_FETCH_LIMIT = 200;
function isTruncatedPage(returned) {
  return returned >= SNOOZED_FETCH_LIMIT;
}
__name(isTruncatedPage, "isTruncatedPage");
async function fetchSnoozed(client) {
  const data = await client.get(`/api/work-items?status=deferred&snoozed=true&limit=${SNOOZED_FETCH_LIMIT}`);
  return { items: sortBySnoozeWake(data.items), truncated: isTruncatedPage(data.items.length) };
}
__name(fetchSnoozed, "fetchSnoozed");
var ShortIdError = class extends Error {
  static {
    __name(this, "ShortIdError");
  }
  constructor(message) {
    super(message);
    this.name = "ShortIdError";
  }
};
function pickShortIdMatch(shortId, items) {
  const prefix = shortId.toLowerCase();
  const matches = items.filter((i) => i.id.toLowerCase().startsWith(prefix));
  if (matches.length === 0) {
    throw new ShortIdError(`No work item found matching short ID "${shortId}"`);
  }
  if (matches.length > 1) {
    const lines = matches.map((i) => `  ${i.id}  [${i.status}]  ${i.title}`).join("\n");
    throw new ShortIdError(`Ambiguous short ID "${shortId}" matches ${matches.length} items. Use a longer prefix:
${lines}`);
  }
  return matches[0].id;
}
__name(pickShortIdMatch, "pickShortIdMatch");
async function resolveId(client, shortId) {
  if (shortId.length >= UUID_LENGTH) return shortId;
  const data = await client.get(`/api/work-items?id_prefix=${encodeURIComponent(shortId)}`);
  return pickShortIdMatch(shortId, data.items);
}
__name(resolveId, "resolveId");
function parseMetadataFlag(raw) {
  if (raw === void 0) return void 0;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid --metadata JSON: ${msg}`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    const kind = Array.isArray(parsed) ? "array" : parsed === null ? "null" : typeof parsed;
    throw new Error(`--metadata must be a JSON object (got ${kind})`);
  }
  return parsed;
}
__name(parseMetadataFlag, "parseMetadataFlag");
function parseExitCodeFlag(raw) {
  if (!/^-?\d+$/.test(raw.trim())) {
    throw new Error(`--exit must be an integer exit code (got "${raw}")`);
  }
  return parseInt(raw, 10);
}
__name(parseExitCodeFlag, "parseExitCodeFlag");
async function resolveIds(client, ids) {
  const resolved = [];
  for (const id of ids) {
    resolved.push(await resolveId(client, id));
  }
  return resolved;
}
__name(resolveIds, "resolveIds");
var ROCK_DISPLAY_NAMES = {
  "prepare-gt-2027": "Prepare GT 2027",
  "raise-capital": "Raise Capital",
  "500-doors": "500 Doors",
  "national-brand": "National Brand",
  "third-flavor": "Third Flavor",
  "none": "No Rock"
};
function formatRockLabel(rock) {
  return ROCK_DISPLAY_NAMES[rock] || rock;
}
__name(formatRockLabel, "formatRockLabel");
function filterPrioritiesByAssignee(data, assignedTo) {
  const want = assignedTo.trim().toLowerCase();
  const keep = /* @__PURE__ */ __name((item) => (item.assigned_to ?? "").trim().toLowerCase() === want, "keep");
  const rocks = data.rocks.map((group) => ({ rock: group.rock, items: group.items.filter(keep) }));
  const serves_no_rock = { rock: data.serves_no_rock.rock, items: data.serves_no_rock.items.filter(keep) };
  const count = rocks.reduce((n, g) => n + g.items.length, 0) + serves_no_rock.items.length;
  return { rocks, serves_no_rock, count };
}
__name(filterPrioritiesByAssignee, "filterPrioritiesByAssignee");
var NEXT_STEP_MAX_LENGTH = 200;
function parseNextStepFlag(raw) {
  if (raw === void 0) return void 0;
  const value = raw.trim();
  if (!value) throw new Error("--next-step cannot be blank");
  if (value.length > NEXT_STEP_MAX_LENGTH) {
    throw new Error(`--next-step must be ${NEXT_STEP_MAX_LENGTH} characters or fewer (got ${value.length})`);
  }
  return value;
}
__name(parseNextStepFlag, "parseNextStepFlag");
var NEXT_STEP_REQUIRED_PROJECTS = ["gt-ops"];
function requireNextStep(project, nextStep, metadata) {
  if (!project || !NEXT_STEP_REQUIRED_PROJECTS.includes(project)) return;
  if (nextStep) return;
  const fromMetadata = metadata?.next_step;
  if (typeof fromMetadata === "string" && fromMetadata.trim()) return;
  throw new Error(
    `${project} items need a next step: add --next-step "<the next move, one line, max ${NEXT_STEP_MAX_LENGTH} chars>"`
  );
}
__name(requireNextStep, "requireNextStep");
function apiErrorMessage(body) {
  try {
    const parsed = JSON.parse(body);
    if (typeof parsed?.error === "string" && parsed.error.trim()) return parsed.error;
  } catch {
  }
  return body;
}
__name(apiErrorMessage, "apiErrorMessage");
function parseCheckByFlag(raw) {
  if (raw === void 0) return void 0;
  const value = raw.trim();
  if (!isValidSnoozeDate(value)) {
    throw new Error(`--check-by must be a real date written YYYY-MM-DD (got "${raw}")`);
  }
  return value;
}
__name(parseCheckByFlag, "parseCheckByFlag");
function parseParentFlag(raw) {
  if (raw === void 0) return void 0;
  const value = raw.trim();
  if (value === "") throw new Error('--parent needs a work item id, or "none" to remove the parent');
  if (value.toLowerCase() === "none") return null;
  return value;
}
__name(parseParentFlag, "parseParentFlag");
var OUTCOMES = ["shipped", "declined", "duplicate", "superseded"];
function parseOutcomeFlag(raw, status) {
  if (raw === void 0) return void 0;
  const value = raw.trim().toLowerCase();
  if (!OUTCOMES.includes(value)) {
    throw new Error(`--outcome must be one of ${OUTCOMES.join(", ")} (got "${raw}")`);
  }
  if (status !== "done" && status !== "rejected") {
    throw new Error("--outcome goes with --status done or --status rejected");
  }
  return value;
}
__name(parseOutcomeFlag, "parseOutcomeFlag");
function hasWorkerUpdateFields(body) {
  return Object.keys(body).some((key) => key !== "id" && key !== "actor");
}
__name(hasWorkerUpdateFields, "hasWorkerUpdateFields");
function buildReparentBody(id, parentId, actor) {
  const body = { id, operation: "reparent", parent_id: parentId };
  if (actor) body.actor = actor;
  return body;
}
__name(buildReparentBody, "buildReparentBody");
function checkByOf(item) {
  const value = item.metadata?.check_by;
  return isValidSnoozeDate(value) ? value : "-";
}
__name(checkByOf, "checkByOf");
function nextStepOf(item) {
  const value = item.metadata?.next_step;
  return typeof value === "string" ? value : "";
}
__name(nextStepOf, "nextStepOf");
function resolveCheckDueDate(flag, today = chicagoToday()) {
  if (flag === true) return today;
  const value = String(flag).trim();
  if (!isValidSnoozeDate(value)) {
    throw new Error(`--check-due takes no value (today) or a date written YYYY-MM-DD (got "${flag}")`);
  }
  return value;
}
__name(resolveCheckDueDate, "resolveCheckDueDate");
function filterCheckDue(items, asOf) {
  return items.filter((i) => checkByOf(i) !== "-" && checkByOf(i) <= asOf).sort((a, b) => checkByOf(a).localeCompare(checkByOf(b)) || a.id.localeCompare(b.id));
}
__name(filterCheckDue, "filterCheckDue");
var HUMAN_ASSIGNEE = "clay";
function resolveCreateAssignee(opts) {
  const explicit = opts.assignedTo?.trim();
  if (opts.human) {
    if (explicit && explicit.toLowerCase() !== HUMAN_ASSIGNEE) {
      throw new Error(`--human assigns ${HUMAN_ASSIGNEE}; it cannot be combined with --assigned-to ${explicit}`);
    }
    return HUMAN_ASSIGNEE;
  }
  return explicit || void 0;
}
__name(resolveCreateAssignee, "resolveCreateAssignee");
function registerWorkItems(program3) {
  const wi = program3.command("work-items").alias("wi").description("Manage work items");
  wi.command("list").description("List work items").option("-p, --project <project>", "Filter by project").option("-s, --status <status>", "Filter by status (comma-separated)", "discovered,triaged,approved,in_progress,review").option("-l, --limit <n>", "Max results", "50").option("--type <type>", "Filter by type (comma-separated)").option("--rock <rock>", "Filter by rock: prepare-gt-2027, raise-capital, 500-doors, national-brand, third-flavor, none").option("--assigned-to <who>", "Filter by assignee (server-side: /api/work-items already supports this param, verified 2026-09-16)").option("--include-initiatives", "Include initiative/sprint container items (excluded by default)").option("--snoozed", "List snoozed items only (parked until a date), soonest wake first").option("--expiring", "List items on the 90-day expiry hold. An agent may re-snooze each ONCE (cc wi snooze); the rest close on their own").option("--inbox", "List only the items waiting in the weekly agent inbox (agent-filed, not yet promoted)").option("--include-inbox", "Include items waiting in the agent inbox (hidden by default, like initiatives)").option("--check-due [date]", "List items whose check_by is today or earlier (or on/before the date given), oldest first").action(async (opts, cmd) => {
    try {
      const client = createClient(program3.opts().url);
      const today = chicagoToday();
      if (opts.expiring) {
        const data2 = await client.get(`/api/work-items?status=deferred&expiring=true&limit=${SNOOZED_FETCH_LIMIT}`);
        const truncated = isTruncatedPage(data2.items.length);
        let items = data2.items;
        if (opts.project) items = items.filter((i) => i.project === opts.project);
        if (opts.assignedTo) items = items.filter((i) => i.assigned_to === opts.assignedTo);
        if (opts.rock) items = items.filter((i) => (i.rock || "none") === opts.rock);
        const holdUntil = /* @__PURE__ */ __name((i) => String(i.metadata?.wait?.hold_until ?? ""), "holdUntil");
        items = [...items].sort((a, b) => holdUntil(a).localeCompare(holdUntil(b)));
        const warning = truncated ? `WARNING: the API sent its ${SNOOZED_FETCH_LIMIT}-item maximum, so more items may be on the expiry hold than are listed` : null;
        respond("cc work-items list --expiring", { items, count: items.length, truncated, warning }, [
          { command: "cc wi snooze -i <id> --until YYYY-MM-DD", description: "Use its one re-snooze (new 90-day window)" },
          { command: "cc wi snooze -i <id> --until YYYY-MM-DD --deadline", description: "It is a real obligation date: no expiry" }
        ]);
        if (!isAgent) {
          console.log(`
${items.length} item(s) on the 90-day expiry hold, closing soonest first:
`);
          table(items.map((i) => ({
            id: i.id.slice(0, 8),
            closes: holdUntil(i) || "-",
            project: i.project || "-",
            title: i.title.slice(0, 60)
          })), ["id", "closes", "project", "title"]);
          if (warning) console.log(`
${warning}`);
        }
        return;
      }
      if (opts.checkDue !== void 0) {
        const asOf = resolveCheckDueDate(opts.checkDue, today);
        const params2 = new URLSearchParams();
        params2.set("check_due", asOf);
        if (opts.project) params2.set("project", opts.project);
        if (opts.status) params2.set("status", opts.status);
        if (opts.rock) params2.set("rock", opts.rock);
        if (opts.assignedTo) params2.set("assigned_to", opts.assignedTo);
        if (opts.type) params2.set("type", opts.type);
        else if (!opts.includeInitiatives && !opts.inbox) params2.set("exclude_type", "initiative");
        if (opts.inbox) params2.set("inbox", "only");
        else if (!opts.includeInbox) params2.set("exclude_inbox", "true");
        const limit = cmd.getOptionValueSource("limit") === "default" ? SNOOZED_FETCH_LIMIT : Math.min(Number(opts.limit), SNOOZED_FETCH_LIMIT);
        params2.set("limit", String(limit));
        const data2 = await client.get(`/api/work-items?${params2}`);
        const items = filterCheckDue(data2.items, asOf);
        const truncated = data2.items.length >= limit;
        const warning = truncated ? `WARNING: the API sent its ${limit}-item maximum, so more items may be due than are listed` : null;
        respond("cc work-items list --check-due", { items, count: items.length, as_of: asOf, truncated, warning }, [
          { command: 'cc wi update -i <id> --next-step "..." --check-by YYYY-MM-DD', description: "Set the next move and the next check" },
          { command: 'cc wi update -i <id> --status done --notes "..."', description: "Close it" }
        ]);
        if (!isAgent) {
          console.log(`
${items.length} item(s) due for a check on or before ${asOf}, oldest first:
`);
          table(items.map((i) => ({
            id: i.id.slice(0, 8),
            check_by: checkByOf(i),
            owner: i.assigned_to || "-",
            project: i.project || "-",
            title: i.title.slice(0, 50),
            next_step: nextStepOf(i).slice(0, 60) || "-"
          })), ["id", "check_by", "owner", "project", "title", "next_step"]);
          if (warning) console.log(`
${warning}`);
        }
        return;
      }
      if (opts.snoozed) {
        const fetched = await fetchSnoozed(client);
        let snoozed = fetched.items;
        if (opts.project) snoozed = snoozed.filter((i) => i.project === opts.project);
        if (opts.assignedTo) snoozed = snoozed.filter((i) => i.assigned_to === opts.assignedTo);
        if (opts.rock) snoozed = snoozed.filter((i) => (i.rock || "none") === opts.rock);
        const summary = summarizeSnoozed(snoozed, today, fetched.truncated);
        const items = snoozed.map((i) => isOverdueWake(i, today) ? { ...i, overdue_wake: true } : i);
        respond("cc work-items list --snoozed", { items, count: items.length, snooze_summary: summary }, [
          { command: `cc wi wake -i <id>`, description: "Wake one now, before its date" },
          { command: `cc wi snooze -i <id> --until YYYY-MM-DD`, description: "Move a wake date" }
        ]);
        if (!isAgent) {
          console.log(`
${items.length} snoozed item(s), soonest wake first:
`);
          table(items.map((i) => ({
            id: i.id.slice(0, 8),
            wake: i.overdue_wake ? `${snoozeUntil(i) ?? "unreadable"} OVERDUE WAKE` : snoozeUntil(i),
            back_to: String(i.metadata?.snooze?.from_status ?? "triaged"),
            expires: snoozeExpiryLabel(i),
            project: i.project || "-",
            title: i.title.slice(0, 60)
          })), ["id", "wake", "back_to", "expires", "project", "title"]);
          console.log(`
${summary.line.replace(": shown above", "")}`);
        }
        return;
      }
      const params = new URLSearchParams();
      if (opts.project) params.set("project", opts.project);
      if (opts.status) params.set("status", opts.status);
      if (opts.limit) params.set("limit", opts.limit);
      if (opts.rock) params.set("rock", opts.rock);
      if (opts.assignedTo) params.set("assigned_to", opts.assignedTo);
      if (opts.type) {
        params.set("type", opts.type);
      } else if (!opts.includeInitiatives) {
        params.set("exclude_type", "initiative");
      }
      if (opts.inbox) {
        params.set("inbox", "only");
        params.delete("exclude_type");
      } else if (!opts.includeInbox) {
        params.set("exclude_inbox", "true");
      }
      const listed = await client.get(`/api/work-items?${params}`);
      let data = listed;
      if (cmd.getOptionValueSource("status") === "default") {
        try {
          const fetched = await fetchSnoozed(client);
          const items = mergeOverdueWakes(listed.items, fetched.items, today);
          data = { items, count: items.length, snooze_summary: summarizeSnoozed(fetched.items, today, fetched.truncated) };
        } catch (snoozeErr) {
          const reason = snoozeErr instanceof ApiError ? `API ${snoozeErr.status}` : "request failed";
          data = { ...listed, snooze_summary: snoozeCheckFailedSummary(reason) };
        }
      }
      respond("cc work-items list", data, [
        { command: `cc wi list --status=done --limit=10`, description: "View completed items" },
        { command: `cc wi create --title "New task" --project mainline-apps`, description: "Create a new work item" },
        { command: `cc wi list --snoozed`, description: "View snoozed items and their wake dates" }
      ]);
      if (!isAgent) {
        console.log(`
${data.count} work items:
`);
        table(data.items.map((i) => ({
          id: i.id.slice(0, 8),
          status: i.overdue_wake ? "OVERDUE WAKE" : i.status,
          priority: i.priority || "-",
          project: i.project || "-",
          rock: i.rock || "none",
          check_by: checkByOf(i),
          title: i.title.slice(0, 60) + (i.inbox_count !== void 0 ? ` [${i.inbox_count === 1 ? "1 item" : `${i.inbox_count} items`}]` : ""),
          notes: i.recent_notes?.length ? String(i.recent_notes.length) : "-"
        })), ["id", "status", "priority", "project", "rock", "check_by", "title", "notes"]);
        const waiting = data.items.reduce((n, i) => n + (i.inbox_count ?? 0), 0);
        if (waiting > 0 && !opts.inbox) {
          console.log(`
${waiting} agent-filed item(s) waiting in the inbox: \`cc wi list --inbox\` (keep one: \`cc wi promote -i <id>\`, drop one: \`cc wi reject -i <id> --notes "why"\`)`);
        }
        const amended = data.items.filter((i) => i.recent_notes?.length);
        if (amended.length) {
          console.log(`
${amended.length} item(s) carry notes \u2014 newest shown, run \`cc wi get <id>\` for all:`);
          for (const i of amended) {
            const n = i.recent_notes[0];
            console.log(`  ${i.id.slice(0, 8)} [${n.created_at.slice(0, 10)}] ${n.note.slice(0, 160)}${n.note.length > 160 ? "\u2026" : ""}`);
          }
        }
        if (data.snooze_summary) console.log(`
${data.snooze_summary.line}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items list",
          e.body,
          String(e.status),
          e.status === 401 ? "Check COMMAND_CENTER_API_KEY" : "Check server logs"
        );
      }
      throw e;
    }
  });
  wi.command("create").description("Create a work item").requiredOption("-t, --title <title>", "Title").option("-d, --description <desc>", "Description").option("-p, --project <project>", "Project name").option("--priority <priority>", "Priority: high, medium, low", "medium").option("--type <type>", "Type: task, finding, initiative, research_request", "task").option("--source <source>", "Source type: human, agent", "human").option("--assigned-to <who>", "Assign to (default: Command Center assigns claude; see --human)").option("--human", "Human-only item (a decision, signature, booking/payment in Clay's name, people conversation, or human-only click): assigns clay").option("--rock <rock>", "Rock: prepare-gt-2027, raise-capital, 500-doors, national-brand, third-flavor, none (defaults to none)").option("--next-step <text>", "The next move, one line (max 200 chars). Required for gt-ops").option("--check-by <date>", "When to look at it again, YYYY-MM-DD (defaults to 7 days out)").option("--created-by <who>", "Created by", "clay").option(
    "--metadata <json>",
    `Structured metadata as JSON object (e.g. '{"severity":"high","files":["a.ts"]}') \u2014 used by nightly reviewers to attach severity, decision_category, files, suggested_fix, and effort without stuffing them into the description.`
  ).action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      let metadata;
      let nextStep;
      let checkBy;
      let assignedTo;
      try {
        nextStep = parseNextStepFlag(opts.nextStep);
        checkBy = parseCheckByFlag(opts.checkBy);
      } catch (flagErr) {
        const msg = flagErr instanceof Error ? flagErr.message : String(flagErr);
        respondError("cc work-items create", msg, "400", 'Example: --next-step "Email Anna the lanes" --check-by 2026-12-11');
        return;
      }
      try {
        assignedTo = resolveCreateAssignee({ assignedTo: opts.assignedTo, human: opts.human });
      } catch (flagErr) {
        const msg = flagErr instanceof Error ? flagErr.message : String(flagErr);
        respondError("cc work-items create", msg, "400", "Use --human alone for a Clay-only item, or --assigned-to <who> alone");
        return;
      }
      try {
        metadata = parseMetadataFlag(opts.metadata);
      } catch (parseErr) {
        const msg = parseErr instanceof Error ? parseErr.message : String(parseErr);
        respondError(
          "cc work-items create",
          msg,
          "400",
          `Pass a valid JSON object, e.g. --metadata '{"severity":"high"}'`
        );
        return;
      }
      try {
        requireNextStep(opts.project, nextStep, metadata);
      } catch (flagErr) {
        const msg = flagErr instanceof Error ? flagErr.message : String(flagErr);
        respondError("cc work-items create", msg, "400", 'Example: --next-step "Email Anna the lanes" --check-by 2026-12-11');
        return;
      }
      const body = {
        title: opts.title,
        description: opts.description,
        project: opts.project,
        priority: opts.priority,
        type: opts.type,
        source_type: opts.source,
        assigned_to: assignedTo,
        rock: opts.rock,
        created_by: opts.createdBy
      };
      if (metadata) body.metadata = metadata;
      if (nextStep !== void 0) body.next_step = nextStep;
      if (checkBy !== void 0) body.check_by = checkBy;
      const data = await client.post("/api/work-items", body);
      respond("cc work-items create", data, [
        ...data.created.length > 0 ? [{ command: `cc wi list --project=${opts.project || "all"}`, description: "List items in project" }] : [],
        ...data.skipped.length > 0 ? [{ command: `cc wi list --status=discovered,triaged`, description: "View open items (duplicate found)" }] : []
      ]);
      if (!isAgent) {
        if (data.created.length > 0) {
          console.log(`Created: ${data.created[0].title} (${data.created[0].id.slice(0, 8)})`);
        }
        if (data.skipped.length > 0) {
          console.log(`Skipped (duplicate): ${data.skipped[0].title} \u2014 ${data.skipped[0].reason}`);
        }
        if (data.errors?.length > 0) {
          console.error(`Failed: ${data.errors[0].error}`);
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items create",
          apiErrorMessage(e.body),
          String(e.status),
          e.status === 401 ? "Check COMMAND_CENTER_API_KEY" : "Check required fields"
        );
      }
      throw e;
    }
  });
  wi.command("bulk-create").description("Create multiple work items from JSON").argument("<json>", "JSON array of items or path to JSON file").action(async (json) => {
    try {
      const client = createClient(program3.opts().url);
      let items;
      try {
        const fs = await import("fs");
        if (fs.existsSync(json)) {
          items = JSON.parse(fs.readFileSync(json, "utf8"));
        } else {
          items = JSON.parse(json);
        }
      } catch {
        items = JSON.parse(json);
      }
      if (!Array.isArray(items)) {
        items = [items];
      }
      const data = await client.post("/api/work-items", { items });
      respond("cc work-items bulk-create", data, [
        { command: `cc wi list`, description: "View all work items" }
      ]);
      if (!isAgent) {
        console.log(`Summary: ${data.summary.created} created, ${data.summary.skipped} skipped, ${data.summary.failed} failed`);
        for (const c of data.created) console.log(`  + ${c.title} (${c.id.slice(0, 8)})`);
        for (const s of data.skipped) console.log(`  ~ ${s.title} \u2014 ${s.reason}`);
        for (const e of data.errors) console.error(`  ! ${e.title} \u2014 ${e.error}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError("cc work-items bulk-create", apiErrorMessage(e.body), String(e.status), "Check JSON format; gt-ops items each need next_step");
      }
      throw e;
    }
  });
  wi.command("get").description("Show one work item in full, including its notes").argument("<id>", "Work item ID (full UUID or short prefix)").action(async (id) => {
    try {
      const client = createClient(program3.opts().url);
      const fullId = await resolveId(client, id);
      const data = await client.get(`/api/work-items/${fullId}`);
      respond("cc work-items get", data, [
        { command: `cc wi update --id ${fullId.slice(0, 8)} --description "..."`, description: "Correct the description" }
      ]);
      if (!isAgent) {
        const i = data.item;
        console.log(`
${i.title}
`);
        console.log(`  id       ${i.id}`);
        console.log(`  project  ${i.project || "-"}`);
        console.log(`  status   ${i.status}   priority ${i.priority || "-"}   type ${i.type || "-"}`);
        console.log(`  created  ${i.created_at}`);
        console.log(`  owner    ${i.assigned_to || "-"}   check by ${checkByOf(i)}`);
        console.log(`  next     ${nextStepOf(i) || "-"}`);
        console.log(`
${i.description || "(no description)"}
`);
        if (data.notes?.length) {
          console.log(`Notes (${data.notes.length}, newest first):`);
          for (const n of data.notes) {
            console.log(`  [${n.created_at.slice(0, 10)} ${n.actor}] ${n.note}`);
          }
        } else {
          console.log("Notes: none");
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items get",
          e.body,
          String(e.status),
          e.status === 404 ? "Check work item ID" : "Check server logs"
        );
      }
      throw e;
    }
  });
  wi.command("update").description("Update a work item").requiredOption("-i, --id <id>", "Work item ID").option("-s, --status <status>", "New status").option("-t, --title <title>", "Replace the title").option(
    "-d, --description <desc>",
    "Replace the description. Use this to CORRECT an item whose description is wrong \u2014 a note does not override the description for readers who only list."
  ).option("--priority <priority>", "New priority: critical, high, medium, low").option("--assigned-to <who>", "Assign to").option("--rock <rock>", "Re-tag rock: prepare-gt-2027, raise-capital, 500-doors, national-brand, third-flavor, none").option("--next-step <text>", "Set the next move, one line (max 200 chars)").option("--check-by <date>", "Set when to look at it again, YYYY-MM-DD").option("--notes <notes>", "Append a note (visible via `cc wi get` and on list)").option(
    "--parent <id>",
    'Move the item under this parent (a sprint or project container; full UUID or short prefix), or "none" to take it out. Status and other fields are kept. Runs before any other change here.'
  ).option("--outcome <outcome>", "With --status done/rejected: shipped, declined, duplicate or superseded (server default: done=shipped, rejected=declined)").option("--actor <actor>", "Actor name", "clay").action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      const fullId = await resolveId(client, opts.id);
      let parentFlag;
      let outcome;
      try {
        parentFlag = parseParentFlag(opts.parent);
        outcome = parseOutcomeFlag(opts.outcome, opts.status);
      } catch (flagErr) {
        const msg = flagErr instanceof Error ? flagErr.message : String(flagErr);
        respondError("cc work-items update", msg, "400", 'Example: --parent 6245a0ab, or --status rejected --outcome duplicate --notes "Merged into <id>"');
        return;
      }
      const body = { id: fullId };
      if (opts.status) body.status = opts.status;
      if (outcome) body.outcome = outcome;
      if (opts.title) body.title = opts.title;
      if (opts.description !== void 0) body.description = opts.description;
      if (opts.priority) body.priority = opts.priority;
      if (opts.assignedTo) body.assigned_to = opts.assignedTo;
      if (opts.rock) body.rock = opts.rock;
      try {
        const nextStep = parseNextStepFlag(opts.nextStep);
        const checkBy = parseCheckByFlag(opts.checkBy);
        if (nextStep !== void 0) body.next_step = nextStep;
        if (checkBy !== void 0) body.check_by = checkBy;
      } catch (flagErr) {
        const msg = flagErr instanceof Error ? flagErr.message : String(flagErr);
        respondError("cc work-items update", msg, "400", 'Example: --next-step "Chase the PO" --check-by 2026-12-11');
        return;
      }
      if (opts.actor) body.actor = opts.actor;
      const otherFields = hasWorkerUpdateFields(body);
      if (opts.notes && (otherFields || parentFlag === void 0)) body.notes = opts.notes;
      let moved = null;
      if (parentFlag !== void 0) {
        const parentId = parentFlag === null ? null : await resolveId(client, parentFlag);
        const moveBody = buildReparentBody(fullId, parentId, opts.actor);
        if (opts.notes && !otherFields) moveBody.notes = opts.notes;
        moved = await client.patch("/api/work-items", moveBody);
        const confirmed = moved.unchanged === true || moved.to_parent_id === parentId && moved.updated?.includes(fullId);
        if (!confirmed) {
          respondError("cc work-items update", "Server did not confirm the move. Check that the Command Center deploy includes reparent, then run `cc wi get`.", "502", "Deploy command-center with operation reparent");
          return;
        }
        if (!otherFields) {
          respond("cc work-items update", moved, [
            { command: `cc wi get ${fullId.slice(0, 8)}`, description: "Read the item back" }
          ]);
          if (!isAgent) {
            console.log(moved.unchanged ? `Unchanged: ${fullId.slice(0, 8)} already there` : `Moved: ${fullId.slice(0, 8)} \u2192 ${parentId ? parentId.slice(0, 8) : "(no parent)"}`);
          }
          return;
        }
      }
      const data = await client.patch("/api/work-items", body);
      if (moved) data.moved = moved;
      respond("cc work-items update", data, [
        { command: `cc wi list --status=${opts.status || "all"}`, description: "View items with this status" }
      ]);
      if (!isAgent) {
        if (data.item) {
          console.log(`Updated: ${data.item.id.slice(0, 8)} \u2192 ${data.item.status}`);
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items update",
          e.body,
          String(e.status),
          e.status === 404 ? "Check work item ID" : "Check allowed status values"
        );
      }
      throw e;
    }
  });
  wi.command("sprint").description(
    "Show this ISO week's sprint container for a project and team; with --create, make it first if it is missing (same title and brief the auto-router uses). Never returns an older week left open."
  ).requiredOption("-p, --project <project>", "Project, e.g. gt-ops").requiredOption("--team <team>", "Team slug, e.g. engineering, ops").option("--create", "Create the container when this week has none").action(async (opts) => {
    const command = "cc work-items sprint";
    try {
      const client = createClient(program3.opts().url);
      const data = opts.create ? await client.post("/api/work-items/sprints/current", { project: opts.project, team: opts.team }) : await client.get(
        `/api/work-items/sprints/current?project=${encodeURIComponent(opts.project)}&team=${encodeURIComponent(opts.team)}`
      );
      respond(command, data, data.item ? [{ command: `cc wi update --id <item> --parent ${data.item.id}`, description: "Move an item into this sprint" }] : [{ command: `cc wi sprint -p ${opts.project} --team ${opts.team} --create`, description: "Create this week's sprint" }]);
      if (!isAgent) {
        if (data.item) {
          console.log(`${data.created ? "Created" : "Current"}: ${data.item.id} ${data.item.title} (${data.item.status})`);
        } else {
          console.log(`No ${opts.team} sprint for ${data.sprint_label} in ${opts.project}. Add --create to make one.`);
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          command,
          e.body,
          String(e.status),
          e.status === 404 ? "Deploy command-center with /api/work-items/sprints/current" : "Check --project and --team"
        );
        return;
      }
      throw e;
    }
  });
  wi.command("promote").description(
    "Take an item out of the weekly agent inbox. It leaves the inbox (unparented) and, if it was discovered, becomes triaged, so it shows on your open list. Comma-separate ids to promote several."
  ).requiredOption("-i, --id <ids>", "Work item ID (full UUID or short prefix); comma-separated for several").option("--notes <notes>", "Why it is worth keeping (added to the item history)").option("--actor <actor>", "Actor name", "clay").action(async (opts) => {
    await runInboxOperation("inbox_promote", "promote", opts);
  });
  wi.command("reject").description(
    "Reject an item waiting in the weekly agent inbox (closes it rejected, outcome declined). A reason is required. Comma-separate ids to reject several."
  ).requiredOption("-i, --id <ids>", "Work item ID (full UUID or short prefix); comma-separated for several").requiredOption("--notes <notes>", "Why it is not needed").option("--actor <actor>", "Actor name", "clay").action(async (opts) => {
    await runInboxOperation("inbox_reject", "reject", opts);
  });
  async function runInboxOperation(operation, verb, opts) {
    const command = `cc work-items ${verb}`;
    const ids = String(opts.id).split(",").map((s) => s.trim()).filter(Boolean);
    const done = [];
    const failed = [];
    try {
      const client = createClient(program3.opts().url);
      for (const raw of ids) {
        try {
          const fullId = await resolveId(client, raw);
          const body = { id: fullId, operation };
          if (opts.notes) body.notes = opts.notes;
          if (opts.actor) body.actor = opts.actor;
          const data = await client.patch("/api/work-items", body);
          const status = data.item?.status;
          const confirmed = verb === "promote" ? data.item?.id === fullId && data.promoted === true : status === "rejected";
          if (!confirmed) {
            failed.push({ id: fullId, error: `Server did not confirm the ${verb}. Check that the Command Center deploy includes the agent inbox, then run \`cc wi get ${fullId.slice(0, 8)}\`.` });
            continue;
          }
          done.push({ id: fullId, status: status ?? "-" });
        } catch (e) {
          if (e instanceof ApiError) {
            failed.push({ id: raw, error: `${e.status}: ${e.body}` });
          } else {
            failed.push({ id: raw, error: e instanceof Error ? e.message : String(e) });
          }
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(command, e.body, String(e.status), "Check COMMAND_CENTER_API_KEY");
        return;
      }
      throw e;
    }
    if (failed.length > 0 && done.length === 0) {
      respondError(
        command,
        failed.map((f) => `${f.id.slice(0, 8)}: ${f.error}`).join(" | "),
        "422",
        "The item must be waiting in an agent inbox (`cc wi list --inbox`); a reject also needs --notes"
      );
      return;
    }
    respond(command, { updated: done, failed, summary: { requested: ids.length, succeeded: done.length, failed: failed.length } }, [
      { command: "cc wi list --inbox", description: "See what is still waiting in the agent inbox" }
    ]);
    if (!isAgent) {
      for (const d of done) console.log(`${verb === "promote" ? "Promoted" : "Rejected"}: ${d.id.slice(0, 8)} -> ${d.status}`);
      for (const f of failed) console.error(`Failed: ${f.id.slice(0, 8)} - ${f.error}`);
    }
  }
  __name(runInboxOperation, "runInboxOperation");
  wi.command("snooze").description(
    "Park a work item until a date. It leaves the open list (status deferred) and the daily wake job puts it back on that date. Use for tripwires: nothing to do until then."
  ).requiredOption("-i, --id <id>", "Work item ID (full UUID or short prefix)").requiredOption("--until <date>", "Wake date, YYYY-MM-DD, after today (Chicago)").option("--notes <notes>", 'Why it is snoozed (added to the "Snoozed until" note)').option("--deadline", "Real obligation date (renewal, filing, lease, event): exempt from the 90-day expiry").option("--no-deadline", "Clear the deadline flag: the item gets a normal 90-day expiry").option("--actor <actor>", "Actor name", "clay").action(async (opts) => {
    try {
      let until;
      try {
        until = parseSnoozeUntilFlag(opts.until);
      } catch (parseErr) {
        const msg = parseErr instanceof Error ? parseErr.message : String(parseErr);
        respondError("cc work-items snooze", msg, "400", "Pass a future date, e.g. --until 2027-01-29");
        return;
      }
      const client = createClient(program3.opts().url);
      const fullId = await resolveId(client, opts.id);
      const body = { id: fullId, operation: "snooze", until };
      if (opts.notes) body.reason = opts.notes;
      if (opts.actor) body.actor = opts.actor;
      if (typeof opts.deadline === "boolean") body.deadline = opts.deadline;
      const data = await client.patch("/api/work-items", body);
      if (data.item?.status !== "deferred" || data.snooze?.until !== until) {
        respondError(
          "cc work-items snooze",
          `Server did not confirm the snooze of ${fullId} until ${until}. The item was NOT snoozed.`,
          "502",
          "Check that the Command Center deploy includes the snooze operation, then run `cc wi get <id>`"
        );
        return;
      }
      respond("cc work-items snooze", data, [
        { command: `cc wi list --snoozed`, description: "View snoozed items and their wake dates" },
        { command: `cc wi wake -i ${fullId.slice(0, 8)}`, description: "Wake it now, before its date" }
      ]);
      if (!isAgent) {
        const expiry = data.wait?.deadline ? "deadline item, no expiry" : `expires ${data.snooze?.expires_on ?? "unknown"}${data.wait?.resnoozes ? ", re-snooze used" : ""}`;
        console.log(`Snoozed: ${fullId.slice(0, 8)} until ${until} (wakes to ${data.snooze?.from_status || "triaged"}; ${expiry})`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items snooze",
          e.body,
          String(e.status),
          e.status === 404 ? "Check work item ID" : e.status === 422 ? "The date must be after today, the item must not be done or rejected, and an item past its 90-day limit gets only one re-snooze" : "Check the date is YYYY-MM-DD and the Command Center deploy includes the snooze operation"
        );
      }
      throw e;
    }
  });
  wi.command("wake").description("Wake a snoozed work item now, before its date. It returns to the status it had.").requiredOption("-i, --id <id>", "Work item ID (full UUID or short prefix)").option("--actor <actor>", "Actor name", "clay").action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      const fullId = await resolveId(client, opts.id);
      const body = { id: fullId, operation: "wake" };
      if (opts.actor) body.actor = opts.actor;
      const data = await client.patch("/api/work-items", body);
      if (data.woke !== true || !data.item || data.item.status === "deferred") {
        respondError(
          "cc work-items wake",
          `Server did not confirm the wake of ${fullId}. The item was NOT woken.`,
          "502",
          "Check that the Command Center deploy includes the wake operation, then run `cc wi get <id>`"
        );
        return;
      }
      respond("cc work-items wake", data, [
        { command: `cc wi get ${fullId.slice(0, 8)}`, description: "Read the woken item" }
      ]);
      if (!isAgent) {
        console.log(`Woke: ${fullId.slice(0, 8)} \u2192 ${data.item.status}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items wake",
          e.body,
          String(e.status),
          e.status === 404 ? "Check work item ID" : e.status === 422 ? "Only a snoozed item can be woken. See `cc wi list --snoozed`" : "Check the Command Center deploy includes the wake operation"
        );
      }
      throw e;
    }
  });
  wi.command("validate").description(
    'Record a validation run on a work item (POST /api/work-items/<id>/validation). A "finding" item cannot be closed done until a real run is recorded here \u2014 see command-center src/lib/server/autonomy-safety.ts getCloseEvidenceBlock.'
  ).requiredOption("-i, --id <id>", "Work item ID (full UUID or short prefix)").requiredOption("--runner <runner>", "What ran it, e.g. vitest, tsc, manual").requiredOption("--revision <sha>", "Git revision the run was against").requiredOption("--command <cmd>", "Exact command that was run").requiredOption("--exit <code>", "Exit code the command returned (integer; 0 means passed)").option("--notes <notes>", "Free-text summary of the run (counts, environment, timestamp, etc.)").option("--artifact-url <url>", "Link to logs/CI output for the run").option("--actor <actor>", "Actor name", "clay").action(async (opts) => {
    try {
      let exitCode;
      try {
        exitCode = parseExitCodeFlag(opts.exit);
      } catch (parseErr) {
        const msg = parseErr instanceof Error ? parseErr.message : String(parseErr);
        respondError("cc work-items validate", msg, "400", "Pass the integer exit code the command returned, e.g. --exit 0");
        return;
      }
      const client = createClient(program3.opts().url);
      const fullId = await resolveId(client, opts.id);
      const body = {
        runner: opts.runner,
        revision: opts.revision,
        command: opts.command,
        status: exitCode === 0 ? "passed" : "failed",
        exit_code: exitCode
      };
      if (opts.notes) body.notes = opts.notes;
      if (opts.artifactUrl) body.artifact_url = opts.artifactUrl;
      if (opts.actor) body.actor = opts.actor;
      const data = await client.post(`/api/work-items/${fullId}/validation`, body);
      respond("cc work-items validate", data, [
        { command: `cc wi update -i ${fullId.slice(0, 8)} -s done --notes "..."`, description: "Close the item now that a validation run is recorded" }
      ]);
      if (!isAgent) {
        console.log(`Recorded ${data.run?.status || body.status} run on ${fullId.slice(0, 8)} \u2014 ${opts.runner} @ ${opts.revision} (exit ${exitCode})`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items validate",
          e.body,
          String(e.status),
          e.status === 404 ? "Check work item ID" : e.status === 403 ? "This key must own or have proposed the item" : "Check runner/revision/command/exit fields match the server schema"
        );
      }
      throw e;
    }
  });
  wi.command("bulk-close").description("Close multiple work items").argument("<ids...>", "Work item IDs").option("-s, --status <status>", "Close status: done, rejected, deferred", "done").option("--notes <notes>", "Closure notes").option("--actor <actor>", "Actor name", "clay").action(async (ids, opts) => {
    try {
      const client = createClient(program3.opts().url);
      const fullIds = await resolveIds(client, ids);
      const data = await client.patch("/api/work-items", {
        ids: fullIds,
        status: opts.status,
        notes: opts.notes,
        actor: opts.actor
      });
      respond("cc work-items bulk-close", data, [
        { command: `cc wi list`, description: "View remaining open items" }
      ]);
      if (!isAgent) {
        console.log(`Closed ${data.summary?.succeeded || 0} of ${data.summary?.requested || 0} items as ${opts.status}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError("cc work-items bulk-close", e.body, String(e.status), "Check IDs and status");
      }
      throw e;
    }
  });
  wi.command("priorities").description("Show open work items grouped by rock (ruling 2026-09-02: rocks are priorities)").option("-p, --project <project>", "Filter by project").option("--all", "Include everything cc wi list hides by default (initiative/sprint containers, system items)").option("--assigned-to <who>", "Filter to one assignee (client-side: /api/work-items/priorities does not accept this param)").action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      const params = new URLSearchParams();
      if (opts.project) params.set("project", opts.project);
      if (opts.all) params.set("include", "all");
      const query = params.toString();
      let data = await client.get(`/api/work-items/priorities${query ? `?${query}` : ""}`);
      if (opts.assignedTo) data = filterPrioritiesByAssignee(data, opts.assignedTo);
      respond("cc work-items priorities", data, [
        { command: `cc wi list --rock=<rock>`, description: "List all items in one rock" }
      ]);
      if (!isAgent) {
        console.log(`
${data.count} open item(s) across ${data.rocks.length} rocks:
`);
        for (const group of data.rocks) {
          console.log(`${formatRockLabel(group.rock)} (${group.items.length})`);
          if (group.items.length === 0) {
            console.log("  (none)");
          } else {
            table(group.items.map((i) => ({
              id: i.id.slice(0, 8),
              status: i.status,
              priority: i.priority || "-",
              type: i.type || "-",
              title: i.title.slice(0, 60)
            })), ["id", "status", "priority", "type", "title"]);
          }
          console.log();
        }
        console.log(`${formatRockLabel(data.serves_no_rock.rock)} \u2014 serves_no_rock (${data.serves_no_rock.items.length})`);
        if (data.serves_no_rock.items.length === 0) {
          console.log("  (none)");
        } else {
          table(data.serves_no_rock.items.map((i) => ({
            id: i.id.slice(0, 8),
            status: i.status,
            priority: i.priority || "-",
            type: i.type || "-",
            title: i.title.slice(0, 60)
          })), ["id", "status", "priority", "type", "title"]);
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc work-items priorities",
          e.body,
          String(e.status),
          e.status === 401 ? "Check COMMAND_CENTER_API_KEY" : "Check server logs"
        );
      }
      throw e;
    }
  });
}
__name(registerWorkItems, "registerWorkItems");

// scripts/cc/commands/context-items.ts
function registerContextItems(program3) {
  const ctx = program3.command("context").alias("ctx").description("Ingest context items (meeting notes, emails)");
  ctx.command("ingest").description("Ingest text content \u2014 AI extracts summary, action items, and spawns work items").requiredOption("-c, --content <text>", "Raw text content").option("-s, --source <source>", "Source type: email, meeting, feedback", "meeting").option("-p, --project <project>", "Project name (auto-detected if omitted)").option("--account <account>", "Source account (email or meeting ID)").option("--people <people>", "Comma-separated names of people involved").action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      const body = {
        source: opts.source,
        content: opts.content
      };
      if (opts.project) body.project = opts.project;
      if (opts.account) body.source_account = opts.account;
      if (opts.people) body.people = opts.people.split(",").map((p) => p.trim());
      const data = await client.post("/api/context-items", body);
      respond("cc context ingest", data, [
        ...data.work_item_ids.length > 0 ? [{ command: `cc wi list --status=discovered`, description: "View spawned work items" }] : [],
        { command: `cc context ingest --source=email --content "..."`, description: "Ingest another item" }
      ]);
      if (!isAgent) {
        console.log(`Ingested: ${data.context_item_id.slice(0, 8)}`);
        console.log(`Relevant: ${data.is_relevant ? "yes" : "no"}`);
        console.log(`Summary: ${data.summary}`);
        if (data.work_item_ids.length > 0) {
          console.log(`Work items created: ${data.work_item_ids.length}`);
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc context ingest",
          e.body,
          String(e.status),
          e.status === 401 ? "Check COMMAND_CENTER_API_KEY" : "Check content field"
        );
      }
      throw e;
    }
  });
  ctx.command("ingest-file").description("Ingest content from a file").argument("<file>", "Path to text file").option("-s, --source <source>", "Source type: email, meeting, feedback", "meeting").option("-p, --project <project>", "Project name").option("--people <people>", "Comma-separated names").action(async (file, opts) => {
    try {
      const fs = await import("fs");
      const content = fs.readFileSync(file, "utf8");
      const client = createClient(program3.opts().url);
      const body = {
        source: opts.source,
        content
      };
      if (opts.project) body.project = opts.project;
      if (opts.people) body.people = opts.people.split(",").map((p) => p.trim());
      const data = await client.post("/api/context-items", body);
      respond("cc context ingest-file", data, [
        { command: `cc wi list --status=discovered`, description: "View spawned work items" }
      ]);
      if (!isAgent) {
        console.log(`Ingested from ${file}: ${data.context_item_id.slice(0, 8)}`);
        console.log(`Summary: ${data.summary}`);
        console.log(`Work items: ${data.work_item_ids.length}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError("cc context ingest-file", e.body, String(e.status), "Check file path and API key");
      }
      throw e;
    }
  });
}
__name(registerContextItems, "registerContextItems");

// scripts/cc/commands/sync.ts
function registerSync(program3) {
  const sync = program3.command("sync").description("Sync integrations and data sources");
  sync.command("app-store").description("Sync App Store Connect metrics (downloads, revenue)").option("--date <date>", "Report date (YYYY-MM-DD)", (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)).action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      const data = await client.post(
        "/api/integrations/app-store/sync",
        { reportDate: opts.date }
      );
      respond("cc sync app-store", data, [
        { command: `cc sync meta-ads`, description: "Also sync Meta Ads data" },
        { command: `cc sync glossy-feedback`, description: "Sync Glossy Sports feedback" }
      ]);
      if (!isAgent) {
        console.log(`App Store sync: ${data.inserted} metrics inserted`);
        if (data.errors?.length > 0) {
          for (const err of data.errors) console.error(`  Error: ${err}`);
        }
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc sync app-store",
          e.body,
          String(e.status),
          e.status === 403 ? "Admin access required" : "Check ASC credentials"
        );
      }
      throw e;
    }
  });
  sync.command("meta-ads").description("Sync Meta ad campaign metrics").option("-m, --month <month>", "Month (YYYY-MM)", (/* @__PURE__ */ new Date()).toISOString().slice(0, 7)).action(async (opts) => {
    try {
      const client = createClient(program3.opts().url);
      const data = await client.post(
        "/api/integrations/meta-ads/sync",
        { month: opts.month }
      );
      respond("cc sync meta-ads", data, [
        { command: `cc sync app-store`, description: "Also sync App Store data" }
      ]);
      if (!isAgent) {
        console.log(`Meta Ads sync: ${data.inserted} metrics inserted for ${opts.month}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc sync meta-ads",
          e.body,
          String(e.status),
          e.status === 403 ? "Admin access required" : "Check Meta API credentials"
        );
      }
      throw e;
    }
  });
  sync.command("glossy-feedback").description("Sync Glossy Sports user feedback into Command Center").action(async () => {
    try {
      const client = createClient(program3.opts().url);
      const data = await client.post(
        "/api/sync/glossy-feedback",
        {}
      );
      respond("cc sync glossy-feedback", data, [
        { command: `cc sync glossy-feedback-status`, description: "Check sync status" },
        { command: `cc wi list --project=glossy-sports`, description: "View Glossy work items" }
      ]);
      if (!isAgent) {
        console.log(data.message);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError("cc sync glossy-feedback", e.body, String(e.status), "Check API key");
      }
      throw e;
    }
  });
  sync.command("glossy-feedback-status").description("Check Glossy Sports feedback sync status").action(async () => {
    try {
      const client = createClient(program3.opts().url);
      const data = await client.get(
        "/api/sync/glossy-feedback"
      );
      respond("cc sync glossy-feedback-status", data, [
        ...data.pending > 0 ? [{ command: `cc sync glossy-feedback`, description: `Sync ${data.pending} pending items` }] : []
      ]);
      if (!isAgent) {
        console.log(`Glossy feedback: ${data.glossy_feedback_count} total, ${data.synced_to_dashboard} synced, ${data.pending} pending`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError("cc sync glossy-feedback-status", e.body, String(e.status), "Check API key");
      }
      throw e;
    }
  });
  sync.command("loop-closure").description("Run loop closure sweep (consolidate agent findings)").action(async () => {
    try {
      const client = createClient(program3.opts().url);
      const data = await client.post(
        "/api/loop-closure/sweep",
        {}
      );
      respond("cc sync loop-closure", data, [
        { command: `cc wi list --status=discovered`, description: "View new findings" }
      ]);
      if (!isAgent) {
        console.log(data.message);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        respondError(
          "cc sync loop-closure",
          e.body,
          String(e.status),
          e.status === 403 ? "Admin access required" : "Check API key"
        );
      }
      throw e;
    }
  });
}
__name(registerSync, "registerSync");

// scripts/cc/cc.ts
var program2 = new Command();
program2.name("cc").description("Command Center CLI \u2014 manage work items, context, and integrations").version("1.0.0").option("--url <url>", "Override base URL (default: https://cc.gallanttiger.com)").action(() => {
  const commands = program2.commands.map((cmd) => ({
    command: `cc ${cmd.name()}`,
    aliases: cmd.aliases(),
    description: cmd.description(),
    subcommands: cmd.commands.map((sub) => ({
      command: `cc ${cmd.name()} ${sub.name()}`,
      description: sub.description()
    }))
  }));
  if (!process.stdout.isTTY) {
    console.log(JSON.stringify({
      ok: true,
      command: "cc",
      result: { commands },
      next_actions: [
        { command: "cc wi list", description: "List open work items" },
        { command: 'cc wi create --title "..." --project ...', description: "Create a work item" },
        { command: 'cc ctx ingest --content "..."', description: "Ingest meeting notes" },
        { command: "cc sync app-store", description: "Sync App Store metrics" }
      ]
    }));
  } else {
    console.log("Command Center CLI\n");
    for (const cmd of commands) {
      console.log(`  ${cmd.command} (${cmd.aliases.join(", ") || "no alias"}) \u2014 ${cmd.description}`);
      for (const sub of cmd.subcommands) {
        console.log(`    ${sub.command} \u2014 ${sub.description}`);
      }
      console.log();
    }
  }
});
registerWorkItems(program2);
registerContextItems(program2);
registerSync(program2);
program2.parseAsync(process.argv).catch((err) => {
  if (err instanceof ReadOnlyKeyError) {
    respondError("cc", err.message, "READ_ONLY_KEY", "");
  }
  if (err instanceof ShortIdError) {
    respondError("cc", err.message, "SHORT_ID", "");
  }
  throw err;
});

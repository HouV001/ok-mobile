/**
 * The phone only shows what the PC reports and sends back small commands. Everything about *how* the two
 * are connected stays behind this interface: link.js is a real PC, demo/demo-pc.js a pretend one.
 *
 * @typedef {object} Link
 * @property {boolean} demo                                   True when no real PC is behind it.
 * @property {string} [id]                                    Which of the paired PCs it is.
 * @property {(listener: (event: LinkEvent) => void) => void} subscribe  Called at once, then on every change.
 * @property {() => void} open                                Connects, or tries again after going offline.
 * @property {(command: Command) => Promise<Result>} send
 * @property {() => void} close                               Lets go of the PC, before turning to another one.
 *
 * @typedef {{ status: 'connecting' | 'online' | 'offline', snapshot: Snapshot | null,
 *   reason?: string | null,                                  Why the PC cannot be reached.
 *   lost?: boolean }} LinkEvent                              The PC no longer knows this phone: pair again.
 *
 * Commands carry ids and choices the PC offered, never paths or arguments: OK-Manager runs as administrator.
 * @typedef {{ cmd: 'startQueue' | 'stopQueue' | 'cancelPower' }
 *   | { cmd: 'runProject', id: string, key?: string, closeOthers?: boolean, closeGame?: boolean }
 *                                                            key: runs that task this once. closeGame: whether its game is closed
 *                                                            when the task has succeeded; without it, the project decides.
 *   | { cmd: 'stopProject', id: string }
 *   | { cmd: 'getScreen', id: string }                       Result: at, image
 *   | { cmd: 'setInQueue', id: string, on: boolean }
 *   | { cmd: 'moveProject', id: string, before: string | null }  Null puts it last in its group.
 *   | { cmd: 'getTasks', id: string }                        Result: tasks
 *   | { cmd: 'setTask', id: string, key: string }
 *   | { cmd: 'setSchedule', on: boolean }
 *   | { cmd: 'setPlan', plan: string, on: boolean }
 *   | { cmd: 'setTime', plan: string, time: string, at: string, on: boolean }  at is "HH:mm".
 *   | { cmd: 'runPlan', plan: string }
 *   | { cmd: 'savePlan', plan: string | null, value: PlanValue }  Null adds a new plan. Result: plan
 *   | { cmd: 'removePlan', plan: string }
 *   | { cmd: 'setPower', action: string }
 *   | { cmd: 'setOption', key: string, value: boolean | string }  One of Options, or the key of one of its choices.
 *   | { cmd: 'closeGame', game: string }                     Stops what plays it first, then closes it for certain.
 *   | { cmd: 'closeGames' }                                  All of them, and the queue.
 *   | { cmd: 'getSettings', id: string }                     Result: tasks, pages, note. Takes a while the first time.
 *   | { cmd: 'setSetting', id: string, page: string, key: string, value: any }  "_enabled" turns a helper on or off.
 *   | { cmd: 'setPlace', id: string, key: 'main' | 'child' }
 *   | { cmd: 'getLog', id: string, after?: number }          Result: lines after that one
 *   | { cmd: 'getCatalog' }                                  Result: catalog
 *   | { cmd: 'addProject' | 'cancelInstall', key: string }   The id of an offer, or of an installation.
 *   | { cmd: 'checkUpdate' | 'updateProject', id: string }
 *   | { cmd: 'setLanguage', key: string }                    The language of OK-Manager on the PC: one of pc.languages.
 *   | { cmd: 'getRuns' }                                     Result: runs, newest first
 *   | { cmd: 'getRunPicture', run: string, item: number }    Result: at, image
 * } Command
 * @typedef {{ ok: boolean, error?: string, rev?: string, at?: string, image?: string, tasks?: Choice[], runs?: Run[], plan?: string,
 *   pages?: Page[], note?: string, catalog?: Offer[], lines?: { n: number, at: string, tone?: 'bad' | 'warn', text: string }[] }} Result
 * @typedef {{ key: string, label: string, hint?: string }} Choice
 *
 * Every time is ISO 8601 with the PC's own UTC offset; the phone shows the PC's clock, wherever the phone is.
 * @typedef {object} Snapshot
 * @property {string} time                                    The PC's clock now.
 * @property {string} today                                   The PC's current day (yyyy-MM-dd), after its daily reset hour.
 * @property {{ name: string, problem?: string | null, note?: string | null, version?: string, app?: string, language?: string,
 *   languages?: Choice[] }} pc                               problem: why nothing can run right now. note: something to know,
 *                                                            though projects can be started. version: of OK-Manager.
 *                                                            app: the version of OK-Mobile this PC has for download.
 * @property {Queue} queue
 * @property {Project[]} projects                             In the PC's list order.
 * @property {Game[]} games                                   The featured ones first. A project whose game the PC does not know,
 *                                                            such as one for an emulator, is in none of them.
 * @property {{ id: string, title: string, text: string | null, percent: number, error: string | null }[]} installs
 * @property {Options} options
 * @property {Schedule | null} schedule                       Null when this PC has no plans.
 * @property {Power} power
 * @property {number} runsRev                                 Changes whenever getRuns would answer differently.
 *
 * @typedef {object} Queue
 * @property {'idle' | 'running' | 'stopping'} state
 * @property {boolean} canStart
 * @property {boolean} canStop
 * @property {string} text
 * @property {string | null} label                            The plan being run, null for the queue itself.
 * @property {string[]} batch                                 Ids of the projects in this run.
 * @property {string[]} plans                                 Ids of the plans being run.
 * @property {{ id: string, key: string, state: 'Pending' | 'Running' | 'Succeeded' | 'Failed' | 'Cancelled' }[]} items
 *                                                            What this run consists of, in its order: projects and their tasks.
 *
 * @typedef {object} Project
 * @property {string} id
 * @property {string} title
 * @property {string | null} subtitle
 * @property {string} [icon]                                  Name of its picture in icons/projects, when it is not the id.
 * @property {boolean} inQueue
 * @property {'Idle' | 'CheckingUpdate' | 'Installing' | 'Running' | 'Stopping' | 'Uninstalling' | 'Error'} runState
 * @property {'Pending' | 'Running' | 'Succeeded' | 'Failed' | 'Cancelled' | null} queueStatus
 * @property {string | null} message                          Null when the PC has nothing to add.
 * @property {string | null} [step]                           What the script says it is doing right now.
 * @property {string} target
 * @property {string} task
 * @property {string} taskKey
 * @property {boolean} canPickTask                            False when there is only one task.
 * @property {boolean} canEdit                                Queue membership and task can be changed now.
 * @property {boolean} canRun
 * @property {boolean} canStop
 * @property {string | null} blocked                          Why it cannot run until something is set up on the PC.
 * @property {string | null} startedAt
 * @property {boolean} hasScreen                              Whether the PC takes pictures of this project at all.
 * @property {string | null} screenAt                         When the latest picture was taken; null when there is none.
 * @property {string | null} game                             Id of the game it plays, when the PC knows it.
 * @property {string | null} runningTask
 * @property {'main' | 'child' | null} place                  Null when there is nothing to choose.
 * @property {boolean} [keepsGame]                            Whether its game stays open when it is started with closeGame: false. Some
 *                                                            projects close it by themselves whatever they are told.
 * @property {string | null} version                          Null when it is not installed.
 * @property {string | null} update                           The version it can be updated to.
 * @property {Record<string, { label: string, state: 'Succeeded' | 'Failed' | 'Cancelled' | null, at: string | null, error: string | null }>} tasks
 *                                                            By key, those that are chosen somewhere or were run today, with what
 *                                                            became of them today, however they were started.
 *
 * @typedef {object} Game
 * @property {string} id
 * @property {string} name
 * @property {boolean} featured                               Has a page even when no project of it was added.
 * @property {boolean} installed                              Whether the game itself was found on the PC.
 * @property {'closed' | 'open' | 'closing'} state
 * @property {string | null} since                            Null also when the game does not tell.
 * @property {string | null} problem                          Why it could not be closed.
 * @property {string[]} projects
 * @property {Offer[]} offers                                 Projects for it that can be added.
 *
 * @typedef {{ id: string, title: string, about: string | null }} Offer
 *
 * @typedef {object} Options                                  Of each list, the chosen key and the choices.
 * @property {boolean} closeGames                             Never two games at once in queues and plans. A game is closed once no
 *                                                            task that follows plays it.
 * @property {string} startRule
 * @property {Choice[]} startRules
 * @property {boolean} wake
 * @property {string} wakeLead
 * @property {Choice[]} wakeLeads
 * @property {boolean} keepAwake
 * @property {boolean} onlyAfterAuto
 * @property {string} countdown
 * @property {Choice[]} countdowns
 * @property {boolean} removeDone
 *
 * @typedef {object} Page                                     The settings of one task, as the project's own window has them.
 * @property {string} id                                      Same as the key of the task.
 * @property {string} name
 * @property {string} [about]
 * @property {string} [group]
 * @property {boolean} general                                For every task of the project.
 * @property {boolean} trigger                                A helper that is on or off instead of being run.
 * @property {boolean} [on]
 * @property {Setting[]} settings
 *
 * @typedef {object} Setting
 * @property {string} key
 * @property {string} label
 * @property {string} [about]
 * @property {'switch' | 'whole' | 'number' | 'text' | 'lines' | 'choice' | 'choices' | 'list'} kind
 * @property {any} value
 * @property {any} default
 * @property {number} [min]
 * @property {number} [max]
 * @property {{ key: any, label: string }[]} [options]
 * @property {{ key: string, any: any[] }[]} [when]           Only matters while all of these settings have one of the values.
 *
 * @typedef {object} Schedule
 * @property {boolean} on                                     The PC starts plans by itself.
 * @property {string} mode                                    What the PC calls the current start rule.
 * @property {string | null} nextAt
 * @property {string[]} nextPlans
 * @property {Plan[]} plans
 *
 * @typedef {object} Plan
 * @property {string} id
 * @property {string} name
 * @property {boolean} on
 * @property {boolean} canRun
 * @property {string | null} nextAt                           When it starts by itself next; null when it does not.
 * @property {{ id: string, at: string, on: boolean, projects: string[], days: number[] | null, tasks: Record<string, string | null> | null }[]} times
 *                                                            days: 0 is Sunday, null every day. tasks: null follows the project.
 * @property {string[][] | null} steps                        Same steps at every time; null when each time has its own projects.
 * @property {Record<string, string | null>[] | null} stepTasks  As steps, with the key of each project's task.
 * @property {boolean} skipDone                               Leaves out what has succeeded today.
 *
 * @typedef {{ name: string, on: boolean, ownProjects: boolean, skipDone: boolean,
 *   times: { at: string, on: boolean, days: number[] | null, projects: Record<string, string | null> | null }[],
 *   steps: Record<string, string | null>[] | null }} PlanValue
 *
 * @typedef {object} Power
 * @property {string} action                                  Key of the chosen option.
 * @property {Choice[]} options
 * @property {string | null} note                             When the choice will not apply, and why.
 * @property {{ label: string, endsAt: string } | null} countdown
 *
 * @typedef {object} Run
 * @property {string} id
 * @property {string} day                                     yyyy-MM-dd, by the PC's daily reset hour.
 * @property {boolean} queue                                  A queue or a plan, and not a single task.
 * @property {string[] | null} plans                          The names of the plans; empty when the PC does not know.
 * @property {string} startedAt
 * @property {string} endedAt
 * @property {'Succeeded' | 'PartialFailed' | 'Failed' | 'Cancelled'} outcome
 * @property {{ id: string, title: string, task: string | null, icon?: string, status: 'Succeeded' | 'Failed' | 'Cancelled', startedAt: string, endedAt: string,
 *   error: string | null, hasPicture: boolean }[]} items
 */

export {};

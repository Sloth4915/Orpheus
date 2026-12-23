"use strict";

/*
This script has most of the stuff that other widgets interact with.
It has global variables, data processing stuff, and a lot of random other things
 */

//#region Variables
let headerControlsShowing = false

const storageKeys = {
    EVENT: "scouting_4915_event",
    DATA: "scouting_4915_data",
    MAPPING: "scouting_4915_mapping",
    ENABLED_APIS: "scouting_4915_apis",
    SETTINGS: "scouting_4915_settings_general",
    SAVED_API_DATA: "scouting_4915_api_saved",
    LISTS: "scouting_4915_lists",
    WIDGETS: "scouting_4915_widgets"
}

const MISSING_LOGO = "https://frc-cdn.firstinspires.org/eventweb_frc/ProgramLogos/FIRSTicon_RGB_withTM.png"

const toolName = "Orpheus"
const version = "2.8.0"

let eventKey
let event_data
let alliances = null
let uploadedData = {}
let dataStatus = {}
let dataUrls = {}
let team_data = {}
let api_data = {}
let tba_match_data = {}
let matches = {}
let scheduleReleased = false

let mapping
let gameMapping = {
    "year": new Date().getFullYear(),
    "win": 3,
    "tie": 1
}

let initialSetup = true
let loadingLayout = false
let loading = 0
let fullyOffline = false

let showTeamIcons

let roundingDigits = 3
let rounding = Math.pow(10, roundingDigits)

let onDesmosLoad = [() => {
    document.querySelector("#top-add-graph").disabled = false
}]

let usingTBA
let usingTBAMatches
let usingTBAMedia
let usingDesmos
let usingMatch13
let usingPeekorobo

let projectorMode = false

let usingOffline = false

let processedData = {
    "orpheus": {
        "data": {
            "number": {},
            "name": {},
            "ranking": {},
            "matches_played": {},
            "Match13": {},
            "Peekorobo": {}
        }
    }
}

let graphSettings = {
    x: "relative",
    points: true,
    bestfit: true
}

let savedLayouts = {}
//#endregion

//#region Init header controls
for (let el of document.querySelector("#top-controls").children) {
    if (el.tagName === "BUTTON" && el.classList.contains("dropdown-button")) {
        el.onclick = function() {
            for (let el of document.getElementsByClassName("top-control-dropdown"))
                el.close()
            let modal = document.querySelector(`dialog[for="${el.id}"]`)
            modal.show()
            headerControlsShowing = false
            setTimeout(() => headerControlsShowing = true, 0)
        }
    } else if (el.tagName === "DIALOG") {
        el.addEventListener("click", () => {
            headerControlsShowing = false
            setTimeout(() => headerControlsShowing = true, 0)
        })
        element("div", "")
        let inner = document.createElement("div")
        inner.innerHTML = el.innerHTML
        el.innerHTML = ""
        el.appendChild(inner)
    }
}

setHeaderControlsPositions()

function setHeaderControlsPositions() {
    for (let el of document.querySelector("#top-controls").children) {
        if (el.tagName === "DIALOG") {
            let button = document.querySelector("#"+el.getAttribute("for"))
            el.style.top = button.getBoundingClientRect().bottom + 4 + "px"
            el.style.left = button.getBoundingClientRect().left + 10 + "px"
        }
    }
}

document.addEventListener("click", () => {
    if (headerControlsShowing) {
        for (let el of document.getElementsByClassName("top-control-dropdown"))
            el.close()
        headerControlsShowing = false
    }
})
//#endregion

//#region Data Processing, Event loading, Mappings, Data Uploads

document.querySelector("#top-load-event").onclick = function() {
    let x = prompt("What is your event code? This can be found on The Blue Alliance. Examples: 2024wabon, 2025pncmp, 2026mil")
    if (x === "get") alert(eventKey)
    else if (x === "clear") {
        localforage.removeItem(storageKeys.EVENT, () => {
            window.location.reload()
        })
    }
    else if (x !== "") {
        localforage.setItem(storageKeys.EVENT, x.toLowerCase(), () => {
            window.location.reload()
        })
    }
}
function loadEvent() {
    if (usingPeekorobo) internalMapping["Peekorobo"] = {
        auto: {"alias": "Auto ACE", "type": "", "table": true},
        teleop: {"alias": "Teleop ACE", "type": "", "table": true},
        endgame: {"alias": "Endgame ACE", "type": "", "table": true},
        ace: {"alias": "ACE", "type": "", "table": true},
    }
    if (usingMatch13) internalMapping["Match13"] = {
        dpr: {"alias": "dpr", "type": "", "table": true},
        elo: {"alias": "elo", "type": "", "table": true},
        epa: {"alias": "epa", "type": "", "table": true},
        sos: {"alias": "sos", "type": "", "table": true},
        xAuto: {"alias": "xAuto", "type": "", "table": true},
        xTele: {"alias": "xTele", "type": "", "table": true},
        xEnd: {"alias": "xEnd", "type": "", "table": true},
        xP: {"alias": "xP", "type": "", "table": true},
    }

    if (usingTBA) {
        internalMapping["name"] = {
            "alias": "Team Name",
            "type": "",
            "table": true
        }
        loadTBA("event/" + eventKey + "/teams", function (data) {
            event_data = data

            for (let team of data) {
                let teamNum = team["team_number"]
                team_data[teamNum] = {}
                team_data[teamNum].Team_Number = teamNum
                team_data[teamNum].Name = team["nickname"]
                team_data[teamNum].TBA = team
                team_data[teamNum].TBA["matches"] = {}
                team_data[teamNum].media = []
                processedData["orpheus"]["data"]["name"][teamNum] = team["nickname"]
                processedData["orpheus"]["data"]["number"][teamNum] = teamNum
                main.hardRefresh()
                if (usingTBAMedia) {
                    loadTBA("team/frc" + teamNum + "/media/" + gameMapping.year, function (data) {
                        team_data[teamNum].TBA.images = []

                        for (let x of data) {
                            if (x.type === "avatar") {
                                team_data[teamNum].Icon = "data:image/png;base64," + x.details["base64Image"]
                                main.hardRefresh()
                            }
                            else if (x.type === "imgur") team_data[teamNum].media.push({type: "image", src: x["direct_url"]})
                            else console.log("Unsupported media type: " + x.type + ". (Team " + teamNum + ")")
                        }
                    })
                }
                /*if (usingStatbotics) {
                    loadOther("https://api.statbotics.io/v3/team_event/" + teamNum + "/" + eventKey, function(data) {
                        for (let key of Object.keys(data["epa"]["breakdown"])) {
                            let realName = ""
                            for (let x of key.split("_")) realName = realName + " " + x.slice(0,1).toUpperCase() + x.slice(1)
                            realName = realName.trim()

                            if (typeof processedData["orpheus"]["data"]["Statbotics"][realName] === "undefined") {
                                processedData["orpheus"]["data"]["Statbotics"][realName] = {}
                                internalMapping["Statbotics"][realName] = {
                                    "alias": realName,
                                    "type": "",
                                    "table": true
                                }
                            }
                            processedData["orpheus"]["data"]["Statbotics"][realName][teamNum] = data["epa"]["breakdown"][key]
                        }
                    })
                }*/
            }
            if (usingMatch13) {
                processedData["orpheus"]["data"]["Match13"]["dpr"] = {}
                processedData["orpheus"]["data"]["Match13"]["elo"] = {}
                processedData["orpheus"]["data"]["Match13"]["epa"] = {}
                processedData["orpheus"]["data"]["Match13"]["sos"] = {}
                processedData["orpheus"]["data"]["Match13"]["xAuto"] = {}
                processedData["orpheus"]["data"]["Match13"]["xTele"] = {}
                processedData["orpheus"]["data"]["Match13"]["xEnd"] = {}
                processedData["orpheus"]["data"]["Match13"]["xP"] = {}
                processedData["orpheus"]["data"]["Match13"]["Component"] = {}
                internalMapping["Match13"]["Component"] = {}
                loadMatch13("events/" + eventKey + "/teams", function(data) {
                    console.warn("m13",data)
                    for (let team of data.teams) {
                        processedData["orpheus"]["data"]["Match13"]["dpr"][team.teamNumber] = team.dpr
                        processedData["orpheus"]["data"]["Match13"]["elo"][team.teamNumber] = team.elo
                        processedData["orpheus"]["data"]["Match13"]["epa"][team.teamNumber] = team.epa
                        processedData["orpheus"]["data"]["Match13"]["sos"][team.teamNumber] = team.sos
                        processedData["orpheus"]["data"]["Match13"]["xAuto"][team.teamNumber] = team.xAuto
                        processedData["orpheus"]["data"]["Match13"]["xTele"][team.teamNumber] = team.xTele
                        processedData["orpheus"]["data"]["Match13"]["xEnd"][team.teamNumber] = team.xEnd
                        processedData["orpheus"]["data"]["Match13"]["xP"][team.teamNumber] = team.xpEnd

                        for (let component of Object.keys(team.components)) {
                            if (typeof processedData["orpheus"]["data"]["Match13"]["Component"][component] === "undefined") {
                                let realName = ""
                                for (let x of component.split("_")) realName = realName + " " + x.slice(0, 1).toUpperCase() + x.slice(1)
                                realName = realName.trim()
                                processedData["orpheus"]["data"]["Match13"]["Component"][component] = {}
                                internalMapping["Match13"]["Component"][component] = {
                                    "alias": realName,
                                    "type": "",
                                    "table": true
                                }
                            }
                            processedData["orpheus"]["data"]["Match13"]["Component"][component][team.teamNumber] = team.components[component]
                        }
                    }
                })
            }
            if (usingPeekorobo) {
                processedData["orpheus"]["data"]["Peekorobo"]["auto"] = {}
                processedData["orpheus"]["data"]["Peekorobo"]["teleop"] = {}
                processedData["orpheus"]["data"]["Peekorobo"]["endgame"] = {}
                processedData["orpheus"]["data"]["Peekorobo"]["ace"] = {}
                loadPeekorobo("event/" + eventKey + "/event_perfs", function(data) {
                    console.warn("peekorobo",data)
                    for (let team of data.perfs) {
                        console.log(team)
                        processedData["orpheus"]["data"]["Peekorobo"]["auto"][team["team_number"]] = team["auto"]
                        processedData["orpheus"]["data"]["Peekorobo"]["teleop"][team["team_number"]] = team["teleop"]
                        processedData["orpheus"]["data"]["Peekorobo"]["endgame"][team["team_number"]] = team["endgame"]
                        processedData["orpheus"]["data"]["Peekorobo"]["ace"][team["team_number"]] = team["ace"]
                    }
                })
            }
        })
        if (usingTBAMatches) {
            loadTBA("event/" + eventKey + "/matches", function (data) {
                tba_match_data = {}
                if (data.length !== 0) {
                    scheduleReleased = true
                    for (let m of data) {
                        if (m["comp_level"] === "qm") {
                            tba_match_data[m["match_number"]] = m

                            let red = []
                            let blue = []
                            for (let x of m["alliances"]["red"]["team_keys"]) red.push(x.substring(3))
                            for (let x of m["alliances"]["blue"]["team_keys"]) blue.push(x.substring(3))

                            if (m["score_breakdown"] !== null) {
                                matches[m["match_number"]] = {
                                    red: red,
                                    blue: blue,
                                    teams: red.concat(blue),
                                    redScore: m["score_breakdown"]["red"]["totalPoints"],
                                    blueScore: m["score_breakdown"]["blue"]["totalPoints"],
                                    winner: m["winning_alliance"],
                                    videos: m["videos"],
                                    done: true
                                }
                            } else {
                                matches[m["match_number"]] = {
                                    red: red,
                                    blue: blue,
                                    teams: red.concat(blue),
                                    done: false
                                }
                            }

                        }
                    }
                }
            })
            loadTBA("event/" + eventKey + "/oprs", function (data) {
                internalMapping["TBA Insights"] = {}
                processedData["orpheus"]["data"]["TBA Insights"] = {}
                processedData["orpheus"]["data"]["TBA Insights"]["OPR"] = {}
                internalMapping["TBA Insights"]["OPR"] = {
                    "alias": "OPR",
                    "type": "",
                    "table": true,
                }
                for (let team of Object.keys(data["oprs"])) {
                    processedData["orpheus"]["data"]["TBA Insights"]["OPR"][parseInt(team.substring(3))] = data["oprs"][team]
                }
            })
            loadTBA("event/" + eventKey + "/rankings", function (data) {

                internalMapping["matches_played"] = {
                    "alias": "Matches Played",
                    "type": "",
                    "table": true
                }
                internalMapping["ranking"] = {
                    "alias": "Event Rank",
                    "type": "",
                    "table": true
                }

                for (let extra in data["extra_stats_info"]) {
                    internalMapping[data["extra_stats_info"][extra]["name"]] = {
                        "alias": data["extra_stats_info"][extra]["name"],
                        "type": "",
                        "table": true,
                    }
                    processedData["orpheus"]["data"][data["extra_stats_info"][extra]["name"]] = {}
                }

                for (let i in data["rankings"]) {
                    let team = parseInt(data["rankings"][i]["team_key"].substring(3))
                    processedData["orpheus"]["data"]["ranking"][team] = data["rankings"][i]["rank"]
                    processedData["orpheus"]["data"]["matches_played"][team] = data["rankings"][i]["matches_played"]

                    for (let extra in data["extra_stats_info"]) {
                        processedData["orpheus"]["data"][data["extra_stats_info"][extra]["name"]][team] = data["rankings"][i]["extra_stats"][extra]
                    }
                }
            })
            loadTBA("event/" + eventKey + "/alliances", function (data) {
                console.log("alliances", data)
                if (data.length > 0) {
                    alliances = {}
                    for (let alliance of data) {
                        let teams = []
                        for (let team of alliance["picks"]) {
                            teams.push(team.substring(3))
                        }
                        alliances[alliance["name"]] = teams
                    }
                }
            }, function() { /* Error, do nothing (means no alliances are out */})
        }
    } else {
        processData()
    }
}

// Import mapping button
document.querySelector("#top-mapping").onclick = function() {
    loadFile(".json", (result) => {
        mapping = JSON.parse(result)
        localforage.setItem(storageKeys.MAPPING, mapping, () => {
            window.location.reload()
        })
    })
}

math.import({
    equal: function(a,b) {
        return a == b
    },
    includes: function(a,b) {
        return (""+a).includes(""+b)
    }
}, {override: true})

let internalMapping = {
    "number": {
        "alias": "Team Number",
        "type": "",
        "table": true
    },
}

function findMatchData(schema, team, match) {
    for (let x of uploadedData[schema])
        if (match == x[mapping[schema]["match_key"]] && team == getTeam(schema, x[mapping[schema]["team_key"]])) return x
    return {}
}
function getTeam(schema, team) {
    if (!isNaN(parseInt(team))) {
        return (parseInt(team))
    }
    else if (typeof team == "string") {
        team = team.toLowerCase()

        //frc4915, frc2910, etc
        if (team.startsWith("frc") && !isNaN(parseInt(team.slice(3))))
            return (parseInt(team.slice(3)))

        // Red 1, Blue 2, etc.
        else if ((team.replaceAll(/\s/g, "").startsWith("red") || team.replaceAll(/\s/g, "").startsWith("blue")) && mapping[schema]["input_format"] === "match")
            return (parseInt(tba_match_data[datum[mapping[schema]["match_key"]]]["alliances"]["red"]["team_keys"][team.slice(team.indexOf(/\s/g)) - 1].slice(3)))

        // Spartronics, Jack in the Bot, etc
        else {
            for (let eventTeam of event_data)
                if (eventTeam["nickname"] === team)
                    return (eventTeam["team_number"])
        }
    }
    console.error("Couldn't find team " + team + " in schema " + schema)
    return -1
}
function processData() {
    // Gives each team their matches
    if (usingTBAMatches) {
        for (let t in team_data) {
            let matches = {}
            for (let m in tba_match_data) {
                if (tba_match_data[m]["alliances"]["blue"]["team_keys"].includes("frc" + t) || tba_match_data[m]["alliances"]["red"]["team_keys"].includes("frc" + t))
                matches[m] = tba_match_data[m]
            }
            team_data[t]["TBA"]["matches"] = matches
        }
    }

    let dataOut = {}
    let teamMedia = {}

    // Get a list of teams
    let teams = new Set()
    for (let schema of Object.keys(mapping)) {
        if (typeof uploadedData[schema] === "undefined") uploadedData[schema] = []
        if (!Array.isArray(uploadedData[schema]) && typeof uploadedData[schema] === "object") uploadedData[schema] = uploadedData[schema][mapping[schema]["data_holder"]]
        for (let datum of uploadedData[schema]) {
            let team = getTeam(schema, datum[mapping[schema]["team_key"]])
            teams.add(team)
            if (typeof team_data[team] === "undefined" && usingTBA) team_data[team] = {}
        }
    }

    function handleData(schema, datumMapping, context) {
        let out = {}
        for (let x of Object.keys(datumMapping)) {
            if (datumMapping[x]["type"]) { // If has type, then we can evaluate
                if (datumMapping[x]["type"] === "comment") {
                    let comments = {}
                    for (let team of teams) comments[team] = {}

                    if (mapping[schema]["input_format"] === "match") {
                        for (let match of uploadedData[schema]) {
                            let team = getTeam(schema, match[mapping[schema]["team_key"]])
                            let matchNum = match[mapping[schema]["match_key"]]
                            let suffix
                            if (!((match[datumMapping[x]["key"]]+"").trim())) continue
                            if (datumMapping[x]["scouter_key"] && match[datumMapping[x]["scouter_key"]]) suffix = " (Match " + matchNum + ", " + match[datumMapping[x]["scouter_key"]] + ")"
                            else suffix = " (Match " + matchNum + ")"
                            comments[team][matchNum] = match[datumMapping[x]["key"]] + suffix
                        }
                    }
                    else {
                        for (let entry of uploadedData[schema]) {
                            let team = getTeam(schema, entry[mapping[schema]["team_key"]])
                            let suffix = ""
                            if (!((entry[datumMapping[x]["key"]]+"").trim())) continue
                            if (datumMapping[x]["scouter_key"] && entry[datumMapping[x]["scouter_key"]]) suffix = " (" + entry[datumMapping[x]["scouter_key"]] + ")"
                            comments[team][0] = entry[datumMapping[x]["key"]] + suffix
                        }
                    }

                    out[x] = comments
                }
                else if (datumMapping[x]["type"] === "ratio" || datumMapping[x]["type"] === "number" || datumMapping[x]["type"] === "accuracy" || datumMapping[x]["type"] === "text") {
                    let data = {}
                    for (let team of teams) data[team] = {}

                    if (mapping[schema]["input_format"] === "match") {
                        for (let match of uploadedData[schema]) {
                            let team = getTeam(schema, match[mapping[schema]["team_key"]])
                            let matchNum = match[mapping[schema]["match_key"]]
                            if (typeof matchNum === "string" && matchNum.startsWith("qm")) matchNum = matchNum.slice(2)
                            matchNum = parseInt(matchNum)

                            let otherBots = {}
                            let alliance
                            let position
                            if (usingTBAMatches) {
                                otherBots = {
                                    "red 1": parseInt(tba_match_data[matchNum]["alliances"]["red"]["team_keys"][0].slice(3)),
                                    "red 2": parseInt(tba_match_data[matchNum]["alliances"]["red"]["team_keys"][1].slice(3)),
                                    "red 3": parseInt(tba_match_data[matchNum]["alliances"]["red"]["team_keys"][2].slice(3)),
                                    "blue 1": parseInt(tba_match_data[matchNum]["alliances"]["blue"]["team_keys"][0].slice(3)),
                                    "blue 2": parseInt(tba_match_data[matchNum]["alliances"]["blue"]["team_keys"][1].slice(3)),
                                    "blue 3": parseInt(tba_match_data[matchNum]["alliances"]["blue"]["team_keys"][2].slice(3))
                                }
                                alliance = tba_match_data[matchNum]["alliances"]["red"]["team_keys"].includes("frc"+team) ? "red" : "blue"
                                position = tba_match_data[matchNum]["alliances"][alliance]["team_keys"].indexOf("frc"+team) + 1
                                otherBots["other 1"] = parseInt(tba_match_data[matchNum]["alliances"][alliance]["team_keys"][((position + 1) % 3)].slice(3))
                                otherBots["other 2"] = parseInt(tba_match_data[matchNum]["alliances"][alliance]["team_keys"][((position) % 3)].slice(3))
                            } // TODO handle offline or non matches stuff

                            let evalContext = Object.assign({
                                "match": matchNum,
                                "team": team,
                                "data": match,
                                "tba": tba_match_data[matchNum],
                                "alliance": alliance,
                                "position": position,
                                "functions": mapping[schema]["functions"]
                            }, context, otherBots)

                            if (datumMapping[x]["type"] === "number" || datumMapping[x]["type"] === "text") data[team][matchNum] = evaluate(datumMapping[x]["formula"], schema, evalContext)
                            else if (datumMapping[x]["type"] === "ratio") {
                                let num = evaluate(datumMapping[x]["numerator"], schema, evalContext)
                                let den = evaluate(datumMapping[x]["denominator"], schema, evalContext)
                                data[team][matchNum] = {
                                    "numerator": num,
                                    "denominator": den,
                                    "ratio": num/den
                                }
                            }
                            else if (datumMapping[x]["type"] === "accuracy") {
                                let fromData = evaluate(datumMapping[x]["formula"], schema, evalContext)
                                let expected = evaluate(datumMapping[x]["expected"], schema, evalContext)

                                data[team][matchNum] = {
                                    "data": fromData,
                                    "expected": expected,
                                    "difference": fromData - expected,
                                }
                            }
                        }

                        // Summarize
                        // average/mean/geomean/median/mode/sum/min/max/ratio
                        if (datumMapping[x]["table"]) { // Only summarize if table is enabled
                            let summarize = datumMapping[x]["summarize"] ? datumMapping[x]["summarize"].toLowerCase() : (datumMapping[x]["type"] == "ratio" ? "ratio" : "mean")
                            // If no summarization is included, set it to mean by default, unless it is a ratio type, in which case leave it as ratio.

                            for (let team of teams) {
                                if (summarize === "average" || summarize === "mean") {
                                    let val = 0
                                    for (let match of Object.keys(data[team])) {
                                        if (datumMapping[x]["type"] === "number") {
                                            let dataPoint = data[team][match]
                                            if (!isNaN(parseFloat(dataPoint))) dataPoint = parseFloat(dataPoint)
                                            val += dataPoint
                                        }
                                        if (datumMapping[x]["type"] === "ratio") {
                                            let dataPoint = data[team][match]["ratio"]
                                            if (!isNaN(parseFloat(dataPoint))) dataPoint = parseFloat(dataPoint)
                                            val += dataPoint
                                        }
                                        if (datumMapping[x]["type"] === "accuracy") val += Math.abs(parseFloat(data[team][match]["difference"]))
                                    }
                                    val /= Object.keys(data[team]).length
                                    data[team]["summarized"] = parseFloat(val)
                                } else if (summarize === "min") {
                                    data[team]["summarized"] = parseFloat(Math.min(...Object.values(data[team])))
                                } else if (summarize === "max") {
                                    data[team]["summarized"] = parseFloat(Math.max(...Object.values(data[team])))
                                } else if (summarize === "sum") {
                                    let val = 0
                                    for (let match of Object.keys(data[team])) {
                                        if (datumMapping[x]["type"] === "number") val += parseFloat(data[team][match])
                                        if (datumMapping[x]["type"] === "ratio") val += parseFloat(data[team][match]["ratio"])
                                        if (datumMapping[x]["type"] === "accuracy") val += parseFloat(Math.abs(data[team][match]["difference"]))
                                    }
                                    data[team]["summarized"] = parseFloat(val)
                                } else if (summarize === "ratio") {
                                    let num = 0
                                    let den = 0
                                    for (let match of Object.keys(data[team])) {
                                        num += parseFloat(data[team][match]["numerator"])
                                        den += parseFloat(data[team][match]["denominator"])
                                    }
                                    data[team]["summarized"] = parseFloat(num / den)
                                    data[team]["sum_num"] = parseFloat(num)
                                    data[team]["sum_den"] = parseFloat(den)
                                }
                                // Todo geomean, median, mode
                            }
                        }
                    } else { // Input type is team
                        for (let teamData of uploadedData[schema]) {
                            let team = getTeam(schema, teamData[mapping[schema]["team_key"]])

                            let evalContext = Object.assign({
                                "team": team,
                                "data": teamData,
                                "functions": mapping[schema]["functions"]
                            }, context)

                            if (datumMapping[x]["type"] === "number") data[team] = parseFloat(evaluate(datumMapping[x]["formula"], schema, evalContext))
                            else if (datumMapping[x]["type"] === "text") data[team] = evaluate(datumMapping[x]["formula"], schema, evalContext)
                            else if (datumMapping[x]["type"] === "ratio") {
                                let num = parseFloat(evaluate(datumMapping[x]["numerator"], schema, evalContext))
                                let den = parseFloat(evaluate(datumMapping[x]["denominator"], schema, evalContext))
                                data[team] = {
                                    "numerator": num,
                                    "denominator": den,
                                    "ratio": num/den
                                }
                            }
                            else if (datumMapping[x]["type"] === "accuracy") {
                                let fromData = parseFloat(evaluate(datumMapping[x]["formula"], schema, evalContext))
                                let expected = parseFloat(evaluate(datumMapping[x]["expected"], schema, evalContext))

                                data[team] = {
                                    "data": fromData,
                                    "expected": expected,
                                    "difference": fromData - expected,
                                }
                            }
                        }

                        // TODO: this can all be simplified because input type team and input type match use largely the same logic, just with a different evalContext and a different output
                    }

                    out[x] = data
                }
                else if (datumMapping[x]["type"] === "media") {
                    for (let team of teams) {
                        if (typeof teamMedia[team] === "undefined") teamMedia[team] = []
                    }
                    for (let i of uploadedData[schema]) {
                        let team = getTeam(schema, i[mapping[schema]["team_key"]])
                        if (typeof datumMapping[x]["key"] === "string") {
                            if (i[datumMapping[x]["key"]].trim() !== "")
                                teamMedia[team].push(i[datumMapping[x]["key"]])
                        }
                        else {
                            for (let key of datumMapping[x]["key"]) {
                                if (typeof i[key] !== "undefined" && i[key].trim() !== "")
                                    teamMedia[team].push(i[key])
                            }
                        }
                    }
                }
                else console.error("Unexpected datum type " + datumMapping[x]["type"] + " for " + x)
            } else {
                out[x] = handleData(schema, datumMapping[x], context)
            }
        }
        return out
    }

    // dataOut
    for (let schema of Object.keys(mapping)) {
        let constants = {}
        if (mapping[schema]["constants"])
            for (let x of Object.keys(mapping[schema]["constants"])) {
                constants[x] = math.evaluate("" + mapping[schema]["constants"][x])
            }

        dataOut[schema] = {
            alias: mapping[schema]["alias"] ? mapping[schema]["alias"] : schema,
            constants,
            data: handleData(schema, mapping[schema]["data"], {"constants": constants})
        }
    }

    teams = [...teams].sort((a,b) => a - b)
    console.log(teams)
    console.log(dataOut)

    processedData = Object.assign({}, processedData, dataOut)

    let orpheus = processedData["orpheus"]
    for (let team of teams) {
        orpheus["data"]["number"][team] = team
    }
    processedData["orpheus"] = orpheus

    for (let teamNum in teamMedia) {
        for (let media of teamMedia[teamNum]) {
            // Add to start instead of pushing to the end. This is so scouting images will always come before images sourced from TBA, which may be outdated
            if (typeof team_data[teamNum] === "undefined") continue
            if (typeof team_data[teamNum]["media"] === "undefined") team_data[teamNum]["media"] = []
            team_data[teamNum].media.unshift({type: "image", src: media})
        }
    }

    setTimeout(() => {
        Events.emit(Events.DATA_PROCESSED)
    },100)
    initialSetup = false
}

function evaluate(expression, schema, context) {
    function replaceConstants(exp, params = {}) {
        exp = (""+exp).replaceAll("#team#", context.team)
                      .replaceAll("#alliance#", context.alliance)
                      .replaceAll("#match#", context.match)
                      .replaceAll("#position#", context.position)

        while (exp.includes("[")) {
            let tag = exp.substring(exp.indexOf("["),exp.indexOf("]") + 1)
            let search = exp.substring(exp.indexOf("[") + 1,exp.indexOf("]")).split(/(?<=[^\\])\./g)
            let val = 0

            for (let i in search) search[i] = search[i].replaceAll("\\.", ".")

            if (search.length === 1) {
                if (params[search[0]]) val = params[search[0]]
                else if (context.constants[search[0]]) val = context.constants[search[0]]
                else val = context.data[search[0]]
            } else if (search[0].toLowerCase() === "tba") {
                if (!usingTBAMatches) {
                    val = ""
                } else {
                    val = context.tba["score_breakdown"]
                    if (val !== null) {
                        let specifier = search.slice(1)
                        if (!(specifier[0] === "red" || specifier[0] === "blue")) specifier.unshift(context.alliance)
                        for (let i of specifier)
                            val = val[i]
                    }
                }
            } else {
                let specifier = search
                if (["red 1", "red 2", "red 3", "blue 1", "blue 2", "blue 3", "other 1", "other 2"].includes(search[0].toLowerCase())) {
                    val = findMatchData(schema, context[search[0].toLowerCase()], context.match)
                    specifier = search.slice(1)
                }
                else val = context.data

                for (let i of specifier)
                    val = val[i]
            }

            if (val === undefined || val === "") val = 0
            if (typeof val === "string") val = `"${val.replaceAll('"', "\\\"").replaceAll("'", "\\\'")}"`
            exp = exp.replace(tag, val)
        }

        return exp
    }

    let functions = {}
    if (context["functions"])
        for (let f of Object.keys(context["functions"]))
            functions[f] = function(...params) {
                let parameters = {}
                for (let x in (context["functions"][f]["params"])) {
                    parameters[(context["functions"][f]["params"])[x]] = params[x]
                }
                return math.evaluate(replaceConstants(context["functions"][f]["returns"], parameters))
            }

    let evaled = math.evaluate(replaceConstants(expression), functions)
    if (typeof evaled === "string") return evaled
    return evaled
}

function csvToJson(csv) {
    let rawFields = csv.split("\n")[0]

    let fields = []
    let inQuote = false
    let current = ""
    for (let char of rawFields) {
        if (char === '"') inQuote = !inQuote
        else if (char === ',' && !inQuote) {
            fields.push(current.trim())
            current = ""
        } else current = current + char
    }
    fields.push(current)

    let str = ""
    inQuote = false
    for (let substring of csv.split("\n").slice(1)) {
        for (let char of substring) {
            str = str + char
            if (char === '"') inQuote = !inQuote
        }
        if (!inQuote) str = str + ","
        str = str + "\n"
        //inQuote = false
    }

    let json = []
    current = ""
    let currentMatch = {}
    inQuote = false
    for (let char of str) {
        if (char === '"') inQuote = !inQuote
        if (char === ',' && !inQuote) {
            current = current.trim()
            if (current.startsWith('"')) current = current.substring(1)
            if (current.endsWith('"')) current = current.substring(0, current.length - 1)
            current = current.replaceAll('""', '"').trim()
            if (!isNaN(parseFloat(current.replaceAll(",", "")))) current = parseFloat(current.replaceAll(",", ""))
            currentMatch[fields[Object.keys(currentMatch).length]] = current

            current = ""
            if (Object.keys(currentMatch).length === fields.length) {
                json.push(currentMatch)
                currentMatch = {}
            }
        } else current = current + char
    }

    return json
}

function getColumnFromID(id) {
    let data = id.split("`")[0]
    let location = id.split("`").slice(1)

    let col
    if (data === "orpheus") {
        col = internalMapping
        for (let x of location) col = col[x]
    }
    else {
        try {
            col = mapping[data]["data"]
            for (let x of location) col = col[x]
        } catch {
            return null
        }
    }

    if (typeof col === "undefined") return null

    let dataCol = processedData[data]["data"]
    for (let x of location) dataCol = dataCol[x]

    let name = col["alias"] ? col["alias"] : id.split("`")[id.split("`").length - 1]

    return {
        name,
        id,
        "mapping": col,
        "table": col["table"] === true ? name : (col["table"] ?? false),
        "graph": col["graph"] === true ? name : (col["graph"] ?? false),
        data: dataCol,
        type: col["type"]
    }
}

function isDataUploaded() {
    if (typeof mapping === "undefined") return false
    for (let key of Object.keys(mapping)) if (typeof uploadedData[key] === "undefined") return false
    return true
}

function dataButtons() {
    let data = document.querySelector("#top-data-buttons")

    if (typeof uploadedData == "undefined") uploadedData = {}

    if (typeof mapping !== "undefined") {
        for (let schema of Object.keys(mapping)) {
            let label = element("div", "", {"innerText": mapping[schema]["alias"] ?? schema}, data)

            let dataInButtons = element("div", "top-button-cluster", {}, data)

            let uploadButton = element("button", dataStatus[schema] === "uploaded" ? "selected" : "", {"innerText": "Upload", "title": "Upload data. You'll need to keep redoing this to update your data."}, dataInButtons)
            uploadButton.addEventListener("click", () => {
                loadFile(".csv,.json", (result, filetype) => {
                    let data
                    filetype = filetype === "csv" || filetype === "json" ? filetype : prompt("What is the filetype? (csv/json)").toLowerCase().trim()
                    if (filetype === "csv") data = csvToJson(result) // Converts CSV to JSON
                    else if (filetype === "json") data = JSON.parse(result) // Parses json
                    else return
                    console.log(data)
                    uploadedData[schema] = data
                    downloadButton.disabled = false
                    saveGeneralSettings()
                    localforage.setItem(storageKeys.DATA, uploadedData, () => {
                        window.location.reload()
                    })
                })
            })

            let apiButton = element("button", dataStatus[schema] === "api" ? "selected" : "", {"innerText": "Load from URL", "title": "Load your scouting data from a URL. Requires internet connectivity for updates"}, dataInButtons)
            apiButton.addEventListener("click", () => {
                let url = prompt("What is the URL for this data? It must return a JSON array or a JSON object where the 'data' key is an array.")
                if (url === null) return
                if (url === "get") {
                    alert(dataUrls[schema])
                    return
                }
                for (let k of Object.keys(dataUrls)) uploadedData[k] = dataUrls[k]
                uploadedData[schema] = url
                localforage.setItem(storageKeys.DATA, uploadedData, () => {
                    downloadButton.disabled = false
                    saveGeneralSettings()
                    window.location.reload()
                })
            })

            let downloadButton = element("button", "", {"innerText": "Download", "id": "top-download-" + schema, "disabled": (typeof uploadedData[schema] === "undefined") || !(uploadedData[schema].length)}, dataInButtons)
            downloadButton.addEventListener("click", () => download((mapping[schema]["alias"] ? mapping[schema]["alias"] : schema) + ".json", JSON.stringify(uploadedData[schema])))

            element("div", "dropdown-pause", {}, data)
        }
    }
}

// Mapping Download
document.querySelector("#top-mapping-download").onclick = () => download("mapping.json", JSON.stringify({
    game: gameMapping,
    mapping_version: 2,
    data: mapping
}))
document.querySelector("#top-mapping-generate").addEventListener("click", openMappingGenerator)

document.querySelector("#top-rounding").onclick = function() {
    let x = prompt("Round to how many digits?")
    x = parseInt(x)
    if (isNaN(x)) return
    roundingDigits = Math.max(Math.min(x, 16), 0)
    rounding = Math.pow(10, roundingDigits)
    saveGeneralSettings()
    setRoundingEl()
    main.hardRefresh()
}
function setRoundingEl() {
    document.querySelector("#top-rounding").innerText = "Rounding: " + (roundingDigits === 0 ? "Integer" : (roundingDigits === 16 ? "Float" : roundingDigits + " digits"))
}

document.querySelector("#top-clear-files").addEventListener("click", () => {
    if (!confirm("Are you sure? This will clear any data, lists, etc and fully reset Orpheus")) return
    localforage.clear(() => {
        window.location.reload()
    })
})
document.querySelector("#top-clear-data").addEventListener("click", () => {
    if (!confirm("Are you sure? This will delete the data and mapping that you have uploaded. Offline data will also be cleared")) return
    localforage.removeItem(storageKeys.DATA, () => {
        localforage.removeItem(storageKeys.MAPPING, () => {
            localforage.removeItem(storageKeys.SAVED_API_DATA, () => {
                location.reload()
            })
        })
    })
})

document.querySelector("#top-share-data").addEventListener("click", () => {
    let data4915 = {
        "mapping": {
            data: mapping,
            game: gameMapping
        },
        "data": {},
        "eventKey": eventKey,
    }
    for (let schema of Object.keys(mapping)) {
        data4915["data"][schema] = dataStatus[schema] === "api" ? dataUrls[schema] : uploadedData[schema]
    }
    download(eventKey + ".data4915", JSON.stringify(data4915))
})
document.querySelector("#top-upload-shared-data").addEventListener("click", () => {
    loadFile(".data4915", (result) => {
        let json = JSON.parse(result)
        console.log(json)
        localforage.setItem(storageKeys.EVENT, json["eventKey"], () => {
            localforage.setItem(storageKeys.MAPPING, json["mapping"], () => {
                localforage.setItem(storageKeys.DATA, json["data"], () => {
                    location.reload()
                })
            })
        })
    })
})

function openMappingGenerator() {
    for (let child of main.children) main.removeChild(child.widget)
    main.addChild(new MappingGenerator())
}

//#endregion

//#region Lists
class List {
    constructor(name, icon, color, sort = List.Sort.NO_CHANGE, teams = [], id = null) {
        this.name = name
        this.icon = icon
        this.sort = sort
        this.color = color
        this.teams = teams
        this.hidden = false
        if (id === null) this.id = Widget.generateId()
        else {
            this.id = id
            uniqueIds.push(id)
        }
    }

    add(team) {
        if (!this.teams.includes(team)) this.teams.push(parseInt(team))
        main.refresh()
        Events.emit(Events.LIST_CHANGE)
    }
    remove(team) {
        if (this.teams.includes(team)) this.teams.splice(this.teams.indexOf(team), 1)
        else if (this.teams.includes(parseInt(team))) this.teams.splice(this.teams.indexOf(parseInt(team)), 1)
        else if (this.teams.includes(""+team)) this.teams.splice(this.teams.indexOf(""+team), 1)
        main.refresh()
        Events.emit(Events.LIST_CHANGE)
    }
    includes(team) {
        for (let i of this.teams) if (i == team) return true
        return false
    }
    indexOf(team) {
        return this.teams.indexOf(team)
    }
    toggle(team) {
        if (this.includes(team)) this.remove(team)
        else this.add(team)
        main.refresh()
        Events.emit(Events.LIST_CHANGE)
    }
    reorder(team, index) {
        let teamIndex = this.indexOf(team)
        ;[this.teams[index], this.teams[teamIndex]] = [this.teams[teamIndex], this.teams[index]]
        main.refresh()
        Events.emit(Events.LIST_CHANGE)
    }

    static ICONS = [
        "favorite",
        "star",
        "check_box",
        "check_circle",
        "cancel",
        "bolt",
        "block",
        "do_not_disturb_on",
        "person",
        //"skull",
        //"handshake",
        "mood",
        "sentiment_satisfied",
        "sentiment_neutral",
        "sentiment_dissatisfied",
        "sentiment_very_dissatisfied",
        "sentiment_sad",
        //"editor_choice",
        "diamond_shine",
        "bookmark",
        "bookmark_flag",
        "bookmark_star",
        //"skull_list",
        "rocket_launch",
        "chess_pawn",
        //"falling",
        //"target",
        "shield",
        "taunt",
        "circle",
        "filter_1",
        "filter_2",
        "filter_3",
        "filter_4",
    ]
    static Colors = Object.freeze({
        RED: {name: "Red", color: "var(--list-red)"},
        WATERMELON: {name: "Watermelon", color: "var(--list-watermelon)"},
        ORANGE: {name: "Orange", color: "var(--list-orange)"},
        GOLD: {name: "Gold", color: "var(--list-gold)"},
        LIME: {name: "Lime", color: "var(--list-lime)"},
        EMERALD: {name: "Emerald", color: "var(--list-emerald)"},
        TURQUOISE: {name: "Turquoise", color: "var(--list-turquoise)"},
        SKY: {name: "Sky", color: "var(--list-sky)"},
        BLUE: {name: "Blue", color: "var(--list-blue)"},
        PURPLE: {name: "Purple", color: "var(--list-purple)"},
        PASTEL_PURPLE: {name: "Pastel Purple", color: "var(--list-purple-pastel)"},
        MAGENTA: {name: "Magenta", color: "var(--list-magenta)"},
        BROWN: {name: "Brown", color: "var(--list-brown)"},
    })

    static Sort = Object.freeze({
        // No change between a team that has no list and a team that is on a list
        NO_CHANGE: 0,
        // Teams with a list set to SORT_ABOVE will be placed above other teams and sorted amongst themselves.
        SORT_ABOVE: 1,
        // Teams with a list set to SORT_BELOW will be placed below other teams and sorted amongst themselves.
        SORT_BELOW: 2,
        // Teams with a list set to HIDE will be hidden unless the team also has a higher priority list that isn't set to HIDE.
        HIDE: 3,
        // Only useful for tables and widgets
        LIST_DEFAULT: 4,
    })

    static ALL = new List("All", "", "", List.Sort.NO_CHANGE, [], "LIST_ALL")
    static red = null
    static blue = null
    static allianceMatch = null

    static from(object) {
        let list = new List(object.name, object.icon, object.color, object.sort, object.teams, object.id)
        list.id = object.id
        uniqueIds.push(this.id)
    }
}
const Lists = {
    selectMode: "qual", // qual, alliance, playoff <- coming soon

    /**
     * List priority goes from 0 to length where 0 is highest priority.
     */
    lists: [],
    add(list) {
        this.lists.push(list)
        main.hardRefresh()
        Events.emit(Events.LIST_CHANGE)
    },
    remove(list) {
        this.lists.splice(this.lists.indexOf(list), 1)
        main.hardRefresh()

        if (list === List.red) List.red = null
        else if (list === List.blue) List.blue = null

        Events.emit(Events.LIST_CHANGE)
    },
    indexOf(list) {
        if (typeof list === "string") {
            for (let l of this.lists) if (l.id === list) return this.lists.indexOf(l)
            return -1
        }
        return this.lists.indexOf(list)
    },
    reorder(list, index) {
        let listIndex = this.indexOf(list)
        ;[this.lists[index], this.lists[listIndex]] = [this.lists[listIndex], this.lists[index]]
        main.hardRefresh()
        Events.emit(Events.LIST_CHANGE)
    },
    getLists(team) {
        let lists = []
        for (let list of this.lists) if (list.includes(team)) lists.push(list)
        return lists
    },
    setListEditPanel() {
        let panel = document.querySelector(".list-edit")
        panel.innerHTML = ""
        for (let list of this.lists) {
            if (list.hidden) continue

            let el = document.createElement("div")
            el.className = "list"

            let moveListHolder = document.createElement("div")
            moveListHolder.className = "list-move"
            el.appendChild(moveListHolder)

            let moveUp = document.createElement("div")
            moveUp.className = "material-symbols-outlined filled list-move-btn"
            moveUp.innerText = "arrow_drop_up"
            moveUp.addEventListener("click", () => {
                Lists.reorder(list, Math.max(Lists.indexOf(list) - 1, 0))
                this.setListEditPanel()
            })
            moveListHolder.appendChild(moveUp)

            let moveDown = document.createElement("div")
            moveDown.className = "material-symbols-outlined filled list-move-btn"
            moveDown.innerText = "arrow_drop_down"
            moveDown.addEventListener("click", () => {
                Lists.reorder(list, Math.min(Lists.indexOf(list) + 1, Lists.lists.length - 1))
                this.setListEditPanel()
            })
            moveListHolder.appendChild(moveDown)

            let listMain = element("div", "list-info-holder", {}, el)

            let listSetup = element("div", "list-info-horizontal", {}, listMain)

            let icon = document.createElement("div")
            icon.className = "material-symbols-outlined filled list-icon"
            icon.innerText = list.icon
            icon.style.color = list.color.color
            listSetup.appendChild(icon)

            let iconChanger = document.createElement("div")
            iconChanger.className = "hidden"
            icon.addEventListener("click", () => {
                setTimeout(() => iconChanger.classList.toggle("hidden"))
            })

            let listColors = document.createElement("div")
            listColors.className = "list-change-holder"
            for (let color of Object.values(List.Colors)) {
                let colorEl = document.createElement("div")
                colorEl.className = "list-icon-color"
                colorEl.title = color.name
                colorEl.style.backgroundColor = color.color
                colorEl.addEventListener("click", () => {
                    list.color = color
                    icon.style.color = color.color
                    main.hardRefresh()
                    Events.emit(Events.LIST_CHANGE)
                })
                listColors.appendChild(colorEl)
            }
            iconChanger.appendChild(listColors)

            let listIcons = document.createElement("div")
            listIcons.className = "list-change-holder"
            for (let iconI of List.ICONS) {
                let iconEl = document.createElement("div")
                iconEl.className = "list-change-icon material-symbols-outlined"
                iconEl.innerText = iconI
                iconEl.title = iconI
                iconEl.addEventListener("click", () => {
                    list.icon = iconI
                    icon.innerText = iconI
                    main.hardRefresh()
                    Events.emit(Events.LIST_CHANGE)
                })
                listIcons.appendChild(iconEl)
            }
            iconChanger.appendChild(listIcons)

            document.addEventListener("click", (e) => {
                if (!iconChanger.contains(e.target)) iconChanger.classList.add("hidden")
            })
            listSetup.appendChild(iconChanger)

            let name = document.createElement("div")
            name.innerText = list.name
            listSetup.appendChild(name)

            let nameEditButton = document.createElement("button")
            nameEditButton.className = "material-symbols-outlined list-name-edit"
            nameEditButton.innerText = "edit"
            nameEditButton.addEventListener("click", () => {
                let x = prompt("New name for " + list.name)
                if (x === null || x.trim() === "") return
                name.innerText = x
                list.name = x
                main.hardRefresh()
                Events.emit(Events.LIST_CHANGE)
            })
            listSetup.appendChild(nameEditButton)

            let dropdown = document.createElement("select")
            let options = {
                "Sort Above": List.Sort.SORT_ABOVE,
                "Default": List.Sort.NO_CHANGE,
                "Sort Below": List.Sort.SORT_BELOW,
                "Hide": List.Sort.HIDE,
            }
            for (let option of Object.keys(options)) {
                let optionEl = document.createElement("option")
                optionEl.innerText = option
                optionEl.setAttribute("value", options[option])
                dropdown.appendChild(optionEl)
            }
            dropdown.value = list.sort
            dropdown.addEventListener("change", () => {
                list.sort = parseInt(dropdown.value)
                main.hardRefresh()
                Events.emit(Events.LIST_CHANGE)
            })
            el.appendChild(dropdown)

            if (list !== List.red && list !== List.blue) {
                let deleteButton = document.createElement("button")
                deleteButton.className = "material-symbols-outlined list-delete"
                deleteButton.innerText = "delete"
                deleteButton.addEventListener("click", () => {
                    if (confirm("Are you sure you want to delete " + list.name + "? This cannot be undone.")) {
                        Lists.remove(list)
                        el.remove()
                    }
                })
                el.appendChild(deleteButton)
            }

            let listTeams = element("div", "material-symbols-outlined list-info-horizontal teams", {"innerText": "groups_3", "title": list.teams}, listMain)
            for (let team of list.teams) {
                element("div", "list-team", {"innerText": team}, listTeams)
            }

            panel.appendChild(el)
        }

        let addList = document.createElement("button")
        addList.innerText = "New List"
        addList.addEventListener("click", () => {
            Lists.add(new List("New List",
                List.ICONS[Math.floor(Math.random() * List.ICONS.length)],
                List.Colors[Object.keys(List.Colors)[Math.floor(Math.random() * Object.keys(List.Colors).length)]]
            ))
            this.setListEditPanel()
        })
        if (List.red !== null) addList.className = "hidden"
        panel.appendChild(addList)

        if (usingTBAMatches) {
            let useAlliances = document.createElement("button")
            useAlliances.innerText = (List.red == null) ? "Use Qual Match" : "Back to Lists"
            panel.appendChild(useAlliances)

            //let modeSelect = element("select", "", {"default": Lists.selectMode}, panel)
            //let qualMode = element("option", "", {"value": "qual", "innerText": "Qual Match"}, modeSelect)
            //let allianceMode = element("option", "", {"value": "alliance", "innerText": "Playoff Alliance"}, modeSelect)

            function setMatch(match) {
                List.allianceMatch = match
                setMatchNum.innerText = "Match " + List.allianceMatch

                let redTeams = []
                let blueTeams = []

                for (let team of tba_match_data[match]["alliances"]["red"]["team_keys"]) redTeams.push(parseInt(team.substring(3)))
                for (let team of tba_match_data[match]["alliances"]["blue"]["team_keys"]) blueTeams.push(parseInt(team.substring(3)))

                if (List.red !== null) {
                    Lists.remove(List.red)
                    Lists.remove(List.blue)
                    List.red = null
                    List.blue = null
                }
                List.red = new List("Red Alliance", "circle", List.Colors.RED, List.Sort.SORT_ABOVE, redTeams)
                Lists.add(List.red)
                List.blue = new List("Blue Alliance", "circle", List.Colors.BLUE, List.Sort.SORT_BELOW, blueTeams)
                Lists.add(List.blue)

                for (let list of this.lists) list.hidden = true
                List.red.hidden = false
                List.blue.hidden = false

                setMatchNum.classList.remove("hidden")
                Events.emit(Events.SET_LISTS_MODE)
            }

            let setMatchNum = document.createElement("button")
            setMatchNum.innerText = "Match " + List.allianceMatch
            if (List.red === null) setMatchNum.className = "hidden"
            setMatchNum.addEventListener("click", () => {
                let x = parseInt(prompt("What qualification match number?"))
                if (isNaN(x)) return
                setMatch.call(this, x)
            })
            panel.appendChild(setMatchNum)

            useAlliances.addEventListener("click", () => {
                if (List.red == null) {
                    let x = parseInt(prompt("What qualification match number?"))
                    if (isNaN(x)) return

                    setMatch.call(this, x)
                } else {
                    for (let list of this.lists) list.hidden = false
                    Lists.remove(List.red)
                    Lists.remove(List.blue)
                    List.red = null
                    List.blue = null
                    Events.emit(Events.SET_LISTS_MODE)
                }
                Lists.setListEditPanel()
            })

            if (alliances !== null) {
                let addAllianceHolder = element("div", "list-info-horizontal add-playoff-alliance", {}, panel)

                let alliancesSelect = element("select", "", {}, addAllianceHolder)
                for (let key of Object.keys(alliances)) {
                    let allianceOption = element("option", "", {"innerText": key, "value": key}, alliancesSelect)
                }

                let addAlliance = element("button", "", {"innerText": "Add Playoff Alliance"}, addAllianceHolder)
                addAlliance.addEventListener("click", () => {
                    Lists.add(new List(alliancesSelect.value,
                        List.ICONS[Math.floor(Math.random() * List.ICONS.length)],
                        List.Colors[Object.keys(List.Colors)[Math.floor(Math.random() * Object.keys(List.Colors).length)]],
                        List.Sort.SORT_ABOVE,
                        alliances[alliancesSelect.value]
                    ))
                    this.setListEditPanel()
                })
            }
        }
    },
    /**
     * Gets and returns the list that affects a particular team
     * @param team - Team number
     * @param scope - An object of list ids and overridden sort.
     * @param showAll
     */
    getSortAffectingTeam(team, scope = {}, showAll = true) {
        for (let list of Lists.lists) {
            if (typeof scope[list.id] !== "undefined") {
                if (list.includes(team) && !list.hidden)
                    return scope[list.id] === List.Sort.LIST_DEFAULT ? list.sort : scope[list.id]
            }
        }
        if (showAll && List.red === null) return List.Sort.NO_CHANGE
        else return List.Sort.HIDE
    },

    /**
     * Saves to browser storage for later :)
     */
    save() {
        let lists = []
        for (let l of this.lists) {
            let lcopy = JSON.parse(JSON.stringify(l))
            lcopy.hidden = false
            if (l !== List.red && l !== List.blue) lists.push(l)
        }
        localforage.setItem(storageKeys.LISTS, JSON.stringify(lists))
    },

    equal(a, b) {
        if (a === null || b === null) return false
        return a.id === b.id
    },
    getFromId(id) {
        if (id === "LIST_ALL") return List.ALL
        for (let l of this.lists) if (l.id === id) return l
        return null
    }
}
Lists.setListEditPanel()
document.querySelector("#top-control-lists").addEventListener("click", () => {
    // Panel opens due to header controls
    Lists.setListEditPanel()
})
//#endregion

//#region Custom Event Handler

const Events = {
    handlers: {},
    on(event, handler, context) {
        if (typeof this.handlers[event] === "undefined") {
            this.handlers[event] = []
        }
        this.handlers[event].push({handler, context})
    },
    emit(event) {
        if (typeof this.handlers[event] !== "undefined") {
            for (let handler of this.handlers[event]) handler.handler.call(handler.context);
        }
        saveLayout()
    },

    // List of Events
    LIST_CHANGE: 1,
    GRAPH_SETTINGS: 2,
    DATA_PROCESSED: 3,
    SET_LISTS_MODE: 4,
    SAVE_LAYOUT: 5, // An event that does nothing except save the layout (because all events save layout when emitted)
}

//#endregion

//#region Theme, Projector Mode, Graph Settings

// Initial theme loading is done in index.html

function changeThemeTo(to) {
    let root = document.querySelector(":root").classList
    root.remove("dark")
    root.remove("spartronics_theme")
    theme = to
    if (theme === "dark") root.add("dark")
    else if (theme === "4915") root.add("spartronics_theme")
    localStorage.setItem("theme4915", theme)
}
// Theme toggle button
document.querySelector("#top-theme").onclick = function() {
    changeThemeTo(theme === "light" ? "dark" : (theme === "dark" ? "4915" : "light"))
}
document.querySelector("#top-projector").addEventListener("click", () => {
    projectorMode = !projectorMode
    document.querySelector("#top-projector").innerText = "Projector Mode: " + (projectorMode ? "Enabled" : "Disabled")

    if (projectorMode) document.querySelector(":root").classList.add("projector")
    else document.querySelector(":root").classList.remove("projector")

    setTimeout(setHeaderControlsPositions, 1000)
})

document.querySelector("#top-graph-x").addEventListener("click", () => {
    graphSettings.x = graphSettings.x === "relative" ? "absolute" : "relative"

    document.querySelector("#top-graph-x").innerText = "X Axis: " + (graphSettings.x === "relative" ? "Relative" : "Absolute")

    saveGeneralSettings()
    main.hardRefresh()
})

document.querySelector("#top-graph-display").addEventListener("click", () => {
    if (graphSettings.points) {
        if (graphSettings.bestfit) {
            graphSettings.points = false
        } else {
            graphSettings.bestfit = true
        }
    } else {
        graphSettings.points = true
        graphSettings.bestfit = false
    }

    if (graphSettings.points) {
        if (graphSettings.bestfit) document.querySelector("#top-graph-display").innerText = "Graphs: Points & Lines"
        else document.querySelector("#top-graph-display").innerText = "Graphs: Only Points"
    } else document.querySelector("#top-graph-display").innerText = "Graphs: Only lines of best fit"

    saveGeneralSettings()
    Events.emit(Events.GRAPH_SETTINGS)
})
//#endregion

//#region Keyboard Controls
let controlPressed = false

document.addEventListener("keydown", (e) => {
    let key = e.key.toLowerCase()
    if (key === "control") controlPressed = true
})
document.addEventListener("keyup", (e) => {
    let key = e.key.toLowerCase()
    if (key === "control") controlPressed = false
})
//#endregion

//#region File and API loading functions (+ download, API Toggles, log download)

// Loads data from TheBlueAlliance
async function loadTBA(sub, onload, onError = null) {
    return loadOther("https://script.google.com/macros/s/AKfycbzgCsOkKkD1Tb9f9w4CPhozHKo5c-c2UmcYI6MQ5_f0cXTM1vTEn-tYQnwrBqp7CIOTLQ/exec?request="+JSON.stringify({src:"tba",url:sub}), onload, onError)
}
async function loadMatch13(sub, onload, onError = null) {
    return loadOther("https://script.google.com/macros/s/AKfycbzgCsOkKkD1Tb9f9w4CPhozHKo5c-c2UmcYI6MQ5_f0cXTM1vTEn-tYQnwrBqp7CIOTLQ/exec?request="+JSON.stringify({src:"match13",url:sub}), onload, onError)
}
async function loadPeekorobo(sub, onload, onError = null) {
    return loadOther("https://script.google.com/macros/s/AKfycbzgCsOkKkD1Tb9f9w4CPhozHKo5c-c2UmcYI6MQ5_f0cXTM1vTEn-tYQnwrBqp7CIOTLQ/exec?request="+JSON.stringify({src:"peekorobo",url:sub}), onload, onError)
}
async function loadOther(url, onload, onError = null, headers = {}) {
    loading++
    setLoadingIndicator()

    if (usingOffline) {
        if (api_data[url]) onload(api_data[url])
        else {
            console.warn("No API data saved")
            fullyOffline = true
            setLoadingIndicator()
        }
        // 100ms pause to prevent race condition given nonexistant load times
        setTimeout(() => {
            loading--
            checkLoading()
        }, 100)
        return
    }

    await fetch(url, {"headers": headers}).then(response => {
        if (!response.ok) {
            throw new Error("Network response was not ok")
        }
        return response.json()
    }).then(data => {
        onload(data)
        api_data[url] = data
        api_data["last_accessed"][url] = Date.now()
        saveAPIData()
        loading--
        checkLoading()
    }).catch(() => {
        if (onError == null) {
            document.querySelector("#connectivity-warning").classList.remove("hidden")
            console.error("An error happened! Might not have any internet :( or website is down", url)
            if (api_data[url]) {
                onload(api_data[url])
                // 100ms pause to prevent race condition given nonexistent load times
                setTimeout(() => {
                    loading--
                    checkLoading()
                }, 100)
            } else {
                console.warn("No API data saved")
                fullyOffline = true
                setLoadingIndicator()
            }
        } else {
            onError()
            loading--
            checkLoading()
        }
    })
}
function checkLoading() {
    if (loading === 0) {
        document.querySelector("#loading").className = "hidden"
        if (mapping !== undefined)
            setTimeout(() => processData(), 1)
    } else setLoadingIndicator()
}
function setLoadingIndicator() {
    if (fullyOffline) {
        document.querySelector("#loading").className = ""
        document.querySelector("#loading-text").innerText = "You may be offline, one of the API services may be down, or the qualification schedule isn't yet released."
        document.querySelector("#loading-status").innerText = "Try turning off the APIs and see if the issue is resolved."
        return
    }
    document.querySelector("#loading").className = ""
    document.querySelector("#loading-text").innerText = "Loading".padEnd(10 - (loading % 4), ".")
    document.querySelector("#loading-status").innerText = "Waiting on " + loading + " requests"
}
function loadFile(accept, listener) {
    let fileInput = element("input", "", {"type": "file", "accept": accept})
    fileInput.addEventListener("change", (e) => {
        const reader = new FileReader()
        reader.onload = (loadEvent) => {
            listener(loadEvent.target.result, filename.split(".").pop().toLowerCase())
        }
        let filename = e.target.files[0].name
        reader.readAsText(e.target.files[0])
    })
    fileInput.click()
}
function download(filename, text) {
    element("a", "", {"href": "data:text/plain;charset=utf-8," + encodeURIComponent(text), "download": filename}).click()
}

document.querySelector("#top-toggle-use-allapi").addEventListener("click", () => {
    usingTBAMedia = usingTBAMatches = usingTBA = usingDesmos = usingMatch13 = usingPeekorobo = true
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-noneapi").addEventListener("click", () => {
    usingTBAMedia = usingTBAMatches = usingTBA = usingDesmos = usingMatch13 = usingPeekorobo = false
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-tbaevent").addEventListener("click", () => {
    usingTBA = !usingTBA
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-tbamatch").addEventListener("click", () => {
    usingTBAMatches = !usingTBAMatches
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-tbamedia").addEventListener("click", () => {
    usingTBAMedia = !usingTBAMedia
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-desmos").addEventListener("click", () => {
    usingDesmos = !usingDesmos
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-match13").addEventListener("click", () => {
    usingMatch13 = !usingMatch13
    setEnabledAPIS()
})
document.querySelector("#top-toggle-use-peekorobo").addEventListener("click", () => {
    usingPeekorobo = !usingPeekorobo
    setEnabledAPIS()
})

document.querySelector("#top-refresh-page").addEventListener("click", () => {
    location.reload()
})

// Saves enabled apis
function setEnabledAPIS() {
    localforage.setItem(storageKeys.ENABLED_APIS, {
        tbaevent: usingTBA,
        tbamatch: usingTBAMatches,
        tbamedia: usingTBAMedia,
        desmos: usingDesmos,
        match13: usingMatch13,
        peekorobo: usingPeekorobo
    }, () => {
        location.reload()
    })
}

document.querySelector("#top-share-logs").addEventListener("click", () => {
    if (confirm("This will create a file containing a lot of information so an Orpheus developer can help to solve an issue. Would you like to proceed?")) {
        let data = JSON.parse(JSON.stringify(uploadedData))
        if (confirm("Would you like any text within your scouting data to be cleared? A situation in which you might want this is if you have comments that you wish to hide or scouter names that you wish to keep private. If you select 'cancel', your full unedited data will be included.")) {
            function anon(chunk) {
                if (Array.isArray(chunk)) {
                    for (let i of chunk) anon(i)
                } else if (typeof chunk === "object") {
                    for (let key of Object.keys(chunk)) {
                        if (typeof chunk[key] === "string" && isNaN(parseFloat(chunk[key]))) chunk[key] = ""
                        else if (typeof chunk[key] === "object") anon(chunk[key])
                    }
                }
            }
            try {
                anon(data)
            } catch (e) {
                console.error("EXCEPTION. Unable to sanitize data", e)
                if (confirm("Unable to sanitize data. Would you still like to proceed? Strings within your data will remain unchanged.")) {
                    data = JSON.parse(JSON.stringify(uploadedData))
                } else return
            }
        }
        if (confirm("For full transparency, the following information is included in the log: Orpheus Version, Current Time, Logs, Data, Mapping, Event Key, Orpheus Settings, API Data, Layouts, Lists, Browser Details. Would you like to proceed?")) {
            download("orpheus_log.json", JSON.stringify({
                version,
                "time": new Date() + "",
                logs,
                errorLogs,
                data,
                mapping,
                gameMapping,
                graphSettings,
                apis: {usingTBA, usingTBAMatches, usingTBAMedia, usingDesmos, usingPeekorobo, usingMatch13, api_data},
                savedLayouts,
                eventKey,
                lists: Lists.lists,
                navigator: {
                    onLine: navigator.onLine,
                    userAgent: navigator.userAgent,
                    language: navigator.language,
                    platform: navigator.platform,
                    vendor: navigator.vendor,
                    mineTypes: navigator.mimeTypes,
                    appVersion: navigator.appVersion,
                }
            }))
        }
    }
})

//#endregion

//#region Context menu (right click menu)
document.addEventListener("contextmenu", (e) => {
    return
    let contextMenu = document.querySelector(".context-menu")

    if (contextMenu.contains(e.target) || controlPressed || e.target.tagName === "A") { // If right clicking on context menu, open browser context menu
        closeContextMenu()
        controlPressed = false // Opening context menu means the keyup event never happens so this fixes that
        return
    }
    else e.preventDefault()

    contextMenu.style.left = e.pageX + "px"
    contextMenu.style.top = e.pageY + "px"
    contextMenu.style.zIndex = document.querySelector(".sticky-header").contains(e.target) ? "10000" : "999"
    contextMenu.removeAttribute("hidden")
    contextMenu.removeAttribute("empty")

    let options = document.querySelector(".context-menu-options")
    while (options.childElementCount > 0) options.children[0].remove()

    function optionEl(name, action) {
        let option = element("button", "context-option", {"innerText": name}, options)
        option.addEventListener("click", () => {
            action()
        })
    }

    let context = e.target.getAttribute("data-context")
})

document.addEventListener("click", closeContextMenu)
document.addEventListener("scroll", closeContextMenu)

function closeContextMenu() {
    document.querySelector(".context-menu").setAttribute("hidden", "hidden")
    document.querySelector(".context-menu").removeAttribute("empty")
}
//#endregion

//#region Save Settings, Load Config File, Layout Loading/Saving
function saveGeneralSettings() {
    localforage.setItem(storageKeys.SETTINGS, {
        "rounding": roundingDigits,
        "graphSettings": graphSettings,
        "showTeamIcons": showTeamIcons,
    })
}
function saveAPIData() {
    api_data["lastSaved"] = new Date().toLocaleString([], {year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit"})
    api_data["apis"] = {
        tbaevent: usingTBA,
        tbamatch: usingTBAMatches,
        tbamedia: usingTBAMedia,
        desmos: false,
        match13: usingMatch13,
        peekorobo: usingPeekorobo
    }

    if (typeof api_data["lastSaved"] === "undefined") document.querySelector("#top-last-saved-apis").innerText = "No data saved"
    else document.querySelector("#top-last-saved-apis").innerText = "Last Saved for offline use: \n" + api_data["lastSaved"]

    localforage.setItem(storageKeys.SAVED_API_DATA, api_data)
}

function exportSettings() {
    let data = {

    }
    download("settings.orpheus", JSON.stringify(data))
}
function importSettings(settings) {

}

document.querySelector("#top-export-settings").addEventListener("click", exportSettings)
document.querySelector("#top-import-settings").addEventListener("click", () => {
    loadFile(["orpheus"], (a) => {
        let data = JSON.parse(a)
        importSettings(data)
    })
})

function saveLayout(key = "_default") {
    if (initialSetup || loadingLayout) return
    savedLayouts[key] = main.out()
    localforage.setItem(storageKeys.WIDGETS, JSON.stringify(savedLayouts))
}
function addLoadLayoutButton(layoutName) {
    let holder = element("div", "top-button-cluster", {}, document.querySelector(".saved-layouts"))

    let button = element("button", "", {"innerText": layoutName}, holder)
    button.addEventListener("click", () => {
        loadingLayout = true
        main.in(JSON.parse(JSON.stringify(savedLayouts[layoutName])))
        loadingLayout = false
        saveLayout()
    })

    let removeButton = element("button", "", {"innerText": "Remove"}, holder)
    removeButton.addEventListener("click", () => {
        holder.remove()
        delete savedLayouts[layoutName]
        localforage.setItem(storageKeys.WIDGETS, JSON.stringify(savedLayouts))
    })
}

main.addRefreshHook(() => saveLayout())

document.querySelector("#top-layout-reset").addEventListener("click", () => {
    for (let child of main.children) main.removeChild(child.widget)
    let table = new Table()
    main.addChild(table)
    table.addColumn(["orpheus`number"])
    if (usingTBA) table.addColumn(["orpheus`name"])
})

//#endregion

//#region Init
let initLoading = 8

localforage.getItem(storageKeys.SETTINGS, (err, settings) => {
    if (settings === null) {
        settings = {
            "rounding": 3,
            "teamPageSettings": {
                "teamInfoWidth": 450,
                "graphHeight": 500,
                "showMatches": true,
            },
            "graphSettings": {
                x: "relative", // relative or absolute
                points: true,
                bestfit: true,
            },
            "showTeamIcons": true,
        }
        localforage.setItem(storageKeys.SETTINGS, settings)
    }

    roundingDigits = settings.rounding
    rounding = Math.pow(10, roundingDigits)
    setRoundingEl()
    showTeamIcons = settings.showTeamIcons

    graphSettings = settings.graphSettings
    document.querySelector("#top-graph-x").innerText = "X Axis: " + (graphSettings.x === "relative" ? "Relative" : "Absolute")
    if (graphSettings.points) {
        if (graphSettings.bestfit) document.querySelector("#top-graph-display").innerText = "Graphs: Points & Lines"
        else document.querySelector("#top-graph-display").innerText = "Graphs: Only Points"
    } else document.querySelector("#top-graph-display").innerText = "Graphs: Only lines of best fit"

    if (!--initLoading) finishInit()
})
localforage.getItem(storageKeys.DATA, (err, val) => {
    uploadedData = val == null ? undefined : val
    if (uploadedData !== null && typeof uploadedData !== "undefined") {
        for (let schema of Object.keys(uploadedData)) {
            if (typeof uploadedData[schema] === "string") {
                dataUrls[schema] = uploadedData[schema]

                // Wrapped in a timeout to prevent a potential race condition when offline with loadOther being called before saved api data is loaded by localforage
                setTimeout(() => loadOther(uploadedData[schema], (data) => {
                    if (Array.isArray(data)) uploadedData[schema] = data
                    else uploadedData[schema] = data["data"]
                }), 1)
                dataStatus[schema] = "api"
            } else {
                dataStatus[schema] = "uploaded"
            }
        }
    }
    if (!--initLoading) finishInit()
})
localforage.getItem(storageKeys.MAPPING, (err, val) => {
    if (val == null) {
        document.querySelector("#top-mapping-download").disabled = true
    } else {
        console.log(mapping)
        mapping = val["data"]
        gameMapping = val["game"]
    }

    if (!--initLoading) finishInit()
})
localforage.getItem(storageKeys.SAVED_API_DATA, (err, val) => {
    api_data = val
    if (api_data === null) api_data = {"last_accessed": {}}
    if (typeof api_data["last_accessed"] === "undefined") api_data["last_accessed"] = {}
    for (let url of Object.keys(api_data["last_accessed"])) {
        // Remove old saved data after 48 hours
        if (Date.now() - api_data["last_accessed"]["url"] > (1000*60*60*48)) {
            delete api_data["last_accessed"][url]
            delete api_data[url]
        }
    }
    if (Object.keys(api_data["last_accessed"]).length === 0) delete api_data["lastSaved"]

    // FIXME need better detection because in my testing this has just not worked at all
    if (!navigator.onLine) {
        document.querySelector(":root").classList.add("offline")
        document.querySelector("#connectivity-warning").classList.remove("hidden")
        console.warn("No Internet")
        usingOffline = true
    }
    if (!--initLoading) finishInit()
})

localforage.getItem(storageKeys.ENABLED_APIS, (err, apis) => {
    if (apis === null) {
        localforage.setItem(storageKeys.ENABLED_APIS, {tbaevent: true, tbamatch: true, tbamedia: true, desmos: true, match13: true, peekorobo: true})
        apis = {tbaevent: true, tbamatch: true, tbamedia: true, desmos: true, match13: true, peekorobo: true}
    }

    if (usingOffline) {
        apis = api_data.apis
    }
    if (typeof api_data["lastSaved"] === "undefined") document.querySelector("#top-last-saved-apis").innerText = "No data saved"
    else document.querySelector("#top-last-saved-apis").innerText = "Last Saved for offline use: \n" + api_data["lastSaved"]

    usingTBA = apis.tbaevent ?? true
    document.querySelector("#top-toggle-use-tbaevent").innerText = "TBA API: " + (usingTBA ? "Enabled" : "Disabled")

    usingTBAMatches = (apis.tbamatch ?? true) && usingTBA
    document.querySelector("#top-toggle-use-tbamatch").innerText = "TBA API (Matches): " + (usingTBAMatches ? "Enabled" : "Disabled")

    usingTBAMedia = (apis.tbamedia ?? true) && usingTBA
    document.querySelector("#top-toggle-use-tbamedia").innerText = "TBA API (Media): " + (usingTBAMedia ? "Enabled" : "Disabled")

    showTeamIcons = showTeamIcons ? (usingTBA && usingTBAMedia) : false
    saveGeneralSettings()

    if (!usingTBA) {
        document.querySelector("#top-toggle-use-tbamatch").disabled = true
        document.querySelector("#top-toggle-use-tbamedia").disabled = true
    }

    showTeamIcons = showTeamIcons && usingTBA && usingTBAMedia
    saveGeneralSettings()

    usingDesmos = apis.desmos ?? true
    document.querySelector("#top-toggle-use-desmos").innerText = "Desmos API: " + (usingDesmos ? "Enabled" : "Disabled")

    usingMatch13 = apis.match13 ?? true
    document.querySelector("#top-toggle-use-match13").innerText = "Match13: " + (usingMatch13 ? "Enabled" : "Disabled")

    usingPeekorobo = apis.peekorobo ?? true
    document.querySelector("#top-toggle-use-peekorobo").innerText = "Peekorobo: " + (usingPeekorobo ? "Enabled" : "Disabled")

    if (!--initLoading) finishInit()
})
localforage.getItem(storageKeys.EVENT, (err, val) => {
    if (val != null) {
        eventKey = val
        document.querySelector("#top-load-event").innerText = val
    }
    if (!--initLoading) finishInit()
})

// Save Lists
localforage.getItem(storageKeys.LISTS, (err, val) => {
    if (val != null) {
        for (let list of JSON.parse(val)) {
            Lists.add(new List(list.name, list.icon, list.color, list.sort, list.teams, list.id))
        }
    } else {
        let hs = new List("Favorite", "star", List.Colors.GOLD, List.Sort.SORT_ABOVE, [])
        let ignore = new List("Ignore", "cancel", List.Colors.WATERMELON, List.Sort.SORT_BELOW, [])
        Lists.add(hs)
        Lists.add(ignore)
    }
    if (!--initLoading) finishInit()
})
Events.on(Events.LIST_CHANGE, () => Lists.save())

// Save/load Layout
localforage.getItem(storageKeys.WIDGETS, (err, val) => {
    if (val != null) {
        let parsed
        try {
            parsed = JSON.parse(val)
        } catch {
            localforage.setItem(storageKeys.WIDGETS, "{}")
            parsed = {}
        }
        if (typeof parsed !== "object") {
            console.error("Something weird happened with the saved layouts...")
            if (!--initLoading) finishInit()
            return
        }
        savedLayouts = parsed
        for (let key of Object.keys(savedLayouts)) {
            console.log("adding", key)
            if (key !== "_default") addLoadLayoutButton(key)
        }
    } else {

    }
    if (!--initLoading) finishInit()
})
document.querySelector(".top-save-layout").addEventListener("click", () => {
    let name = prompt("What do you want to call this layout?")
    if (name !== null) {
        let existing = typeof savedLayouts[name] !== "undefined"
        savedLayouts[name] = main.out()
        localforage.setItem(storageKeys.WIDGETS, JSON.stringify(savedLayouts))
        if (!existing) addLoadLayoutButton(name)
    }
})

// Version and Title
for (let el of document.querySelectorAll(".tool-name"))
    el.innerText = toolName + (usingOffline ? " (Offline)" : "")
for (let el of document.querySelectorAll(".version"))
    el.innerText = toolName + " v"+version

// Add widgets buttons
for (let button of document.querySelectorAll("[for='top-control-widgets'] button")) {
    let type = button.getAttribute("data-widget-type")
    button.addEventListener("click", () => {
        let widget
        if (type === "table") {
            widget = new Table()
            main.addChild(widget)
            widget.addColumn("orpheus`number")
            widget.setTeams(Object.keys(team_data))
            main.hardRefresh()
        }
        else if (type === "graph") {
            widget = new Graph()
            main.addChild(widget)
        }
        else if (type === "info") {
            widget = new TeamInfo()
            widget.redoList()
            main.addChild(widget)
        }
        else if (type === "media") {
            widget = new TeamMedia()
            main.addChild(widget)
        }
        else if (type === "comments") {
            widget = new Comments()
            main.addChild(widget)
        }
        else if (type === "matches") {
            widget = new Matches()
            main.addChild(widget)
        }
    })
}

function finishInit() {
    // Final Prep
    if (desmosReady) document.querySelector("#top-add-graph").disabled = false

    dataButtons()
    setLoadingIndicator()
    document.querySelector("#loading").className = "hidden"
    if (typeof eventKey !== "undefined" && typeof mapping !== "undefined" && isDataUploaded()) {
        Events.on(Events.DATA_PROCESSED, () => {
            loadingLayout = true
            setTimeout(() => {
                console.log("loading saved layout")
                if (typeof savedLayouts["_default"] === "undefined") {
                    let table = new Table()
                    main.addChild(table)
                    table.addColumn(["orpheus`number"])
                    if (usingTBA) table.addColumn(["orpheus`name"])
                } else {
                    try {
                        main.in(JSON.parse(JSON.stringify(savedLayouts["_default"])))
                    } catch {
                        document.querySelector("#top-layout-reset").click()
                    }
                }
                loadingLayout = false
                saveLayout()
            }, 0)
        })

        loadEvent()
    } else {
        document.querySelector("#loading").className = "hidden"
        main.addChild(new Welcome())
    }
}

//#endregion

/**
 * This file is hosted on Google Apps Script by Spartronics4915 with API keys. It is included in the Github Repository, but editing it there will not change anything.
 * Last Updated: 06 Dec 2026
 */

const TBA_KEY = ""
const MATCH13_KEY = "Bearer "
const PEEKOROBO_KEY = ""

function doGet(e) {
    try {
        let request = JSON.parse(e.parameter.request)
        Logger.log(JSON.stringify(request))

        if (request.src && request.url) {
            if (request.src === "tba") {
                let data = JSON.parse(UrlFetchApp.fetch('https://www.thebluealliance.com/api/v3/' + request.url, {
                    method: 'get',
                    headers: {
                        'X-TBA-Auth-Key': TBA_KEY
                    },
                    muteHttpExceptions: true
                }).getContentText())
                Logger.log(data)
                return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
            }
            if (request.src === "match13") {
                let data = JSON.parse(UrlFetchApp.fetch('https://actions.match13.com/v1/' + request.url, {
                    method: 'get',
                    headers: {
                        'Authorization': MATCH13_KEY
                    },
                    muteHttpExceptions: true
                }).getContentText())
                Logger.log(data)
                return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
            }
            if (request.src === "peekorobo") {
                let data = JSON.parse(UrlFetchApp.fetch('https://peekorobo-db-bec52087b7e6.herokuapp.com/' + request.url, {
                    method: 'get',
                    headers: {
                        'X-API-Key': PEEKOROBO_KEY
                    },
                    muteHttpExceptions: true
                }).getContentText())
                Logger.log(data)
                return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
            }
        }
        return null
    } catch {
        return null
    }
}

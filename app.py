import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache for feed data to avoid rate limits or slow load times
# Caches data for 10 minutes (600 seconds)
feed_cache = {
    "data": None,
    "timestamp": 0
}

def clean_html(raw_html):
    """Remove HTML tags and normalize whitespace for plaintext tweet drafting."""
    if not raw_html:
        return ""
    # Strip HTML tags
    clean = re.sub(r'<[^>]+>', '', raw_html)
    # Collapse multiple spaces and newlines
    return ' '.join(clean.split())

def fetch_and_parse_feed():
    """Fetches the Google Cloud BigQuery release notes Atom feed and parses it into structured updates."""
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        req = urllib.request.Request(FEED_URL, headers=headers)
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
        
        root = ET.fromstring(xml_data)
        ns = "{http://www.w3.org/2005/Atom}"
        entries = root.findall(f"{ns}entry")
        
        parsed_updates = []
        
        for entry in entries:
            title = entry.find(f"{ns}title").text or "Release Note"
            updated = entry.find(f"{ns}updated").text or ""
            entry_id = entry.find(f"{ns}id").text or ""
            
            link_elem = entry.find(f"{ns}link")
            link = link_elem.attrib.get('href') if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
            
            content_elem = entry.find(f"{ns}content")
            content_html = content_elem.text if content_elem is not None else ""
            
            # Google Cloud release notes typically combine multiple updates for a single day into one entry.
            # They use <h3>Header Type</h3> followed by paragraphs/lists.
            # We parse them into separate, discrete updates for finer-grained reading and tweeting.
            matches = re.findall(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', content_html, re.DOTALL)
            
            if not matches:
                # Fallback if there are no <h3> headers in the content HTML
                plain_desc = clean_html(content_html)
                parsed_updates.append({
                    "id": entry_id,
                    "date": title,
                    "updated": updated,
                    "type": "General",
                    "body_html": content_html.strip(),
                    "text_content": plain_desc,
                    "link": link
                })
            else:
                for idx, (h_type, body) in enumerate(matches):
                    h_type = h_type.strip()
                    body_clean = body.strip()
                    plain_desc = clean_html(body_clean)
                    
                    # Create a unique ID for each sub-update using the entry ID and index
                    sub_id = f"{entry_id}#update-{idx}"
                    
                    parsed_updates.append({
                        "id": sub_id,
                        "date": title,
                        "updated": updated,
                        "type": h_type,
                        "body_html": body_clean,
                        "text_content": plain_desc,
                        "link": link
                    })
                    
        return parsed_updates, None
    except Exception as e:
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    # Refresh cache if forced or expired (10 minutes) or if cache is empty
    if force_refresh or not feed_cache["data"] or (now - feed_cache["timestamp"] > 600):
        data, error = fetch_and_parse_feed()
        if error:
            # Fall back to stale cache if we have one
            if feed_cache["data"]:
                return jsonify({
                    "updates": feed_cache["data"],
                    "warning": f"Failed to fetch live feed ({error}). Serving cached notes.",
                    "cached_at": feed_cache["timestamp"]
                })
            return jsonify({"error": f"Failed to fetch feed: {error}"}), 500
        
        feed_cache["data"] = data
        feed_cache["timestamp"] = now
        
    return jsonify({
        "updates": feed_cache["data"],
        "cached_at": feed_cache["timestamp"]
    })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)

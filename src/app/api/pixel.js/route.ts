import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;
  const script = `(function(){
  var ep = "${origin}/api/stream";
  window.VektorisPixel = {
    track: function(payload) {
      var params = new URLSearchParams(window.location.search);
      var source = params.get("utm_source") || "Organic / Direct";
      return fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: (payload && payload.account) || window.location.hostname,
          channel: (payload && payload.channel) || source,
          eventType: (payload && payload.eventType) || "pageview",
          adSpendUsd: (payload && payload.adSpendUsd) || 0,
          closedWonArrUsd: (payload && payload.closedWonArrUsd) || 0,
          sourceConnector: "Vektoris First-Party Pixel"
        })
      }).then(function(r){ return r.json(); });
    }
  };
})();`;

  return new NextResponse(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

"use client";

import Link from "next/link";

const sections = [
  {
    title: "Start here: Overview", icon: "🏈",
    purpose: "Your starting point for the NFL database. It gives you a quick look at the selected competition, season, teams and game results.",
    read: [
      "Use the filters to switch between regular season, playoffs, seasons and teams. Some pages have their own filters.",
      "The historical game database is the foundation for the team records, trends and original prediction backtests.",
      "A number is only as useful as the games behind it. Check the date range and sample size before drawing a conclusion."
    ],
    takeaway: "Overview tells you where to look. The other pages help explain what the numbers mean."
  },
  {
    title: "Games", icon: "📅",
    purpose: "These pages let you inspect the schedule, real results and the matchups behind historical trends.",
    pages: [
      ["Game Tracker", "The current-season workspace for upcoming and completed games. It shows kickoff times, scores, game status, game details and available betting lines. ESPN schedule updates can move a future kickoff when a game is flexed or rescheduled."],
      ["Matchup Analyzer", "Compares two teams using their previous meetings. Head-to-head history is context, not a prediction by itself. Rosters, coaches and team strength change over time."],
      ["Game Drill-Down", "Opens the individual games behind a team's record or a selected trend. Use it to verify that a pattern is real and see which opponents and game situations produced it."]
    ],
    takeaway: "Game pages show what actually happened. A result is different from a prediction about what will happen next."
  },
  {
    title: "Teams", icon: "🛡️",
    purpose: "These pages summarize how teams perform and where their points come from.",
    pages: [
      ["Team Performance", "A team report card. W-L-T means wins, losses and ties. Win percentage is the share of games won. Home and away splits show whether results differ by venue. PF/G is points scored per game; PA/G is points allowed per game."],
      ["Team Points", "Focuses on scoring: points scored, points allowed and how those numbers compare across teams or situations. High scoring alone does not necessarily mean a team is strong if it also gives up a lot of points."]
    ],
    takeaway: "Look at both sides of the ball and the number of games in the sample—not just the team's rank."
  },
  {
    title: "Betting results", icon: "🎯",
    purpose: "These pages grade completed games against the betting spread and game total. They answer a different question from who won.",
    pages: [
      ["Against Spread", "ATS means against the spread. The spread is a handicap. If Buffalo is -3.5, Buffalo must win by 4 or more for Buffalo to cover. If Buffalo wins by 3 or fewer—or loses—the opponent covers. A whole-number line can push if the adjusted result lands exactly on the line."],
      ["Over/Under", "The total is the expected combined score. If the line is 44.5, a combined score of 45 or more is Over; 44 or fewer is Under. On a whole-number total, an exact tie is a push."]
    ],
    takeaway: "A team can win the game and still lose against the spread. A high-scoring game can still finish Under if the total line was higher."
  },
  {
    title: "Predictions", icon: "🔮",
    purpose: "The prediction tools estimate future outcomes, explain the model's reasoning and measure how forecasts have performed.",
    pages: [
      ["Predictions", "Shows the model's projected score, expected winning margin, win probability and confidence for upcoming games. A 70% win probability means the model estimates that team would win about 70 times in 100 similar situations—not that this particular win is certain."],
      ["Model Performance", "Grades saved pregame forecasts against final scores. Winner accuracy measures how often the more-likely winner was correct. ATS and Over/Under accuracy are graded only when a usable closing line exists. Margin MAE and Total MAE measure the average size of the score-projection miss; lower is better. Confidence calibration compares predicted confidence with actual results."],
      ["Why This Pick", "Explains the matchup inputs behind a forecast, including Elo team strength, home-field advantage, recent scoring and points allowed, team efficiency, quarterback performance, injury information and weather when available. These are model inputs—not proof that one factor caused the forecast."],
      ["Simulation Center", "Runs repeated computer simulations using historical forecast errors to show a range of possible outcomes and estimated win, cover and total probabilities. It is a what-if analysis, not thousands of real games. The simulation currently uses the historical core-model baseline for its residual calibration; newer external-context adjustments are excluded from the simulation mean until they have their own historical validation. The historical validation section requires at least 100 calibration games."],
      ["Market Predictions", "This is the main model workspace. It brings together the historical walk-forward backtest, current-week forecasts, saved pregame snapshots, model performance and data-feed health. The forecast compares the model's estimated outcome with the available spread and total. A disagreement with the market is a reason to investigate—not an automatic bet."]
    ],
    takeaway: "Treat a forecast as an estimate. Model Performance and out-of-sample validation help show whether the model has earned confidence over time."
  },
  {
    title: "Analytics", icon: "📊",
    purpose: "Analytics pages search the historical database for patterns. They describe past games; they do not know what will happen next.",
    pages: [
      ["Trend Finder", "Ranks teams by a selected recent pattern, such as wins, ATS results or Over/Under results. You can choose a recent-game window or all available games. A trend over five games is much weaker evidence than a pattern repeated across many seasons."],
      ["Season Trends", "Compares seasons, including home and away results, favorite and underdog outcomes, totals and scoring averages."],
      ["Streak Tracker", "Shows current runs of wins, losses, covers, non-covers, Overs or Unders, along with the longest streak in the selected history."],
      ["Market Insights", "Studies how betting lines and market outcomes have behaved in the historical dataset. It can reveal patterns in expectations versus results, but does not establish a profitable strategy."],
      ["Situational Trends", "Splits results into contexts such as home/away, favorite/underdog or opponent type. Use the sample count to judge whether a split is meaningful."],
      ["Performance Insights", "Collects broader historical findings into a more readable report. Treat patterns as questions to investigate, not rules that always hold."]
    ],
    takeaway: "A trend is a description of history, not a guarantee that the same thing will happen again."
  },
  {
    title: "Market Predictions: how the model works", icon: "🧠",
    purpose: "The current team model has a defined version and combines a historical core with newer context for upcoming games.",
    pages: [
      ["Historical core", "The walk-forward baseline uses Elo team ratings, home-field advantage, and each team's recent scoring and points allowed. It processes games in date order and only uses information available before each tested game. Elo ratings move after results and regress toward league average between seasons."],
      ["Recent form", "The current core model uses up to the last 10 games for scoring and points-allowed form. When a team has fewer games, the available sample is smaller and the estimate is less established."],
      ["Current context", "Upcoming forecasts can also use nflverse weekly team and player statistics, quarterback performance, current injury reports and Open-Meteo stadium weather. These data feeds are separate from the historical game table."],
      ["Important backtest distinction", "The historical walk-forward baseline is still based on the original game-history inputs. Historical point-in-time copies of the newer team, player, injury and weather context are not available for every past game. That means the contextual upcoming forecast and the older baseline are not identical models and should not be compared as if they were."],
      ["Model version", "The version label identifies the team ATS/Over-Under model release. It is a tracking label, not an accuracy score. A newer version is not automatically better; performance on new, untouched games is what matters."]
    ],
    takeaway: "The app separates what has been tested historically from newer information available for today's forecasts. That distinction prevents us from overstating model performance."
  },
  {
    title: "Forecast snapshots and game timing", icon: "⏱️",
    purpose: "A forecast needs to be preserved as it looked before kickoff so it can be graded fairly afterward.",
    pages: [
      ["Saved pregame forecast", "The app records the forecast, model version, date, spread, total, probabilities and feature snapshot before kickoff. Reopening Market Predictions loads the latest saved report; it does not silently rerun the model."],
      ["No changes after kickoff", "Once a game starts, its saved pregame forecast is frozen. The game can remain visible as Live, but a later refresh must not replace the pregame prediction with information learned during the game."],
      ["Forecast refresh", "Refresh Forecasts generates and saves a new report for eligible upcoming games. Re-running does not create a duplicate snapshot for an unchanged game and unchanged forecast signature. New information or a new forecast run can create a new saved run; prior snapshots remain available for grading."],
      ["Grading", "After final scores are available, saved forecasts are matched to the result. Ties are excluded from winner-accuracy grading; ATS pushes and total pushes are excluded from those market accuracy denominators. A missing line means that market result cannot be graded."],
      ["Current NFL week", "The forecast board groups the NFL week from Tuesday through Monday so Thursday, Sunday and Monday games remain together, including holiday weeks."]
    ],
    takeaway: "The saved pregame snapshot is the record used for a fair comparison. A forecast should never get credit for information that arrived after kickoff."
  },
  {
    title: "Data feeds and updates", icon: "🔄",
    purpose: "Several public feeds support the app. Their update status and coverage can differ, so a missing value does not mean the model has made up a number.",
    pages: [
      ["Historical games", "The games database remains the source for historical scores, manually entered lines and the long-term record of games. The external-data refresh does not overwrite these game rows."],
      ["nflverse", "Supplies weekly team and player statistics, including quarterback production, and weekly injury/practice reports. These datasets are community-maintained and may arrive after games or reports are updated."],
      ["Weather", "Open-Meteo supplies stadium-area forecast information for upcoming games. Weather adjustments are limited and are not applied to indoor/retractable-roof venues in the same way as outdoor games."],
      ["Current Vegas lines", "The current-lines view loads and displays saved odds for upcoming games when available. It is separate from the historical closing-line archive."],
      ["ESPN closing lines", "The closing-line job matches completed games to ESPN odds and saves closing spread and total separately from manually entered lines. When a closing value exists, it is preferred for ATS, totals and related historical analysis; otherwise the app falls back to the manual line. ESPN's public odds endpoint is undocumented and may occasionally fail or leave a game unmatched."],
      ["Schedule updates", "The schedule sync checks future games and updates their date or kickoff time when ESPN reports a flex or reschedule. It is not intended to rewrite scores or historical game results."],
      ["Feed health", "Market Predictions shows each source's sync status, last sync and record counts. Ready means records were loaded; Needs attention means the source reported a problem. A healthy feed does not guarantee that every player or game has complete information."]
    ],
    takeaway: "Always check the data-source status and timestamps. The model can only use information that was successfully collected."
  }
];

const glossary = [
  ["W-L-T", "Wins – Losses – Ties."],
  ["PF/G and PA/G", "Points for per game and points against per game."],
  ["ATS", "Against the spread: did the team beat the handicap, not simply win the game?"],
  ["Spread", "The point handicap assigned to a matchup. A negative number usually marks the favorite."],
  ["Closing line", "The final available spread or total near kickoff. It is stored separately from a manually entered line."],
  ["O/U", "Over/Under: whether the combined final score finished above or below the total line."],
  ["Favorite / Underdog", "The favorite is expected to win; the underdog is expected to lose. The spread indicates the expected margin."],
  ["Elo", "A rating of team strength. Beating a strong team generally helps more than beating a weak one; losing to a weaker team generally hurts more."],
  ["Win probability", "The model's estimated chance that a team wins, expressed as a percentage."],
  ["Cover probability", "The model's estimated chance that a team beats the spread. It is not the same as win probability."],
  ["Over probability", "The model's estimated chance that the combined score finishes above the listed total."],
  ["Confidence", "A label based on how far the model's win probability is from 50/50: High is a stronger lean, Moderate is a middle lean and Low is closer to even. It is not a separate guarantee of accuracy."],
  ["Sample size", "How many games support a statistic or model input. Small samples can swing sharply."],
  ["Walk-forward backtest", "A historical test that processes games in time order and only uses information that would have been available before each game."],
  ["Accuracy", "The percentage of graded predictions that were correct. Always read it beside the number of games graded."],
  ["MAE", "Mean absolute error: the average size of a miss, ignoring whether the forecast was too high or too low. For a projected margin of 4 and an actual margin of 10, the miss is 6 points. Lower is better."],
  ["Bias", "The average direction of the model's errors. Positive or negative bias indicates a consistent tendency to project too high or too low, depending on the metric's sign convention."],
  ["Calibration", "Checks whether predicted probabilities match real-world frequency. If events assigned 70% probability happen about 70% of the time over enough cases, those forecasts are well calibrated."],
  ["Brier score", "A probability-forecast scoring rule based on the squared difference between a probability and the actual outcome. Lower is better."],
  ["Log loss", "Another probability-forecast score that penalizes confident predictions that turn out wrong. Lower is better."],
  ["Residual", "The difference between a forecast and the actual result. The simulation uses historical residuals to represent the range of ways a forecast can miss."],
  ["Push", "A tie against a whole-number spread or total. It is neither a win nor a loss and is excluded from the relevant accuracy calculation."],
  ["Model version", "A label for a particular release of the model. It helps identify which model produced a forecast; it is not a performance rating."]
];

export default function PlainEnglishGuide() {
  return <main className="guide-shell">
    <style jsx>{`
      .guide-shell{min-height:100vh;background:#0b1420;color:#edf3fa;padding:28px 18px 80px;font-family:inherit}
      .guide-wrap{max-width:1040px;margin:0 auto}
      .guide-top{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:26px}
      .guide-back{display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:10px 15px;border:0;border-radius:8px;background:#e7b84e;color:#151b24;text-decoration:none;font:inherit;font-weight:800;cursor:pointer;transition:.16s ease}.guide-back:hover{background:#f0c65e}
      .guide-hero{padding:28px;border:1px solid #30445b;border-radius:18px;background:linear-gradient(135deg,#17283b,#101b2a);margin-bottom:22px}
      .eyebrow{color:#e8bd5a;font-size:12px;font-weight:900;letter-spacing:.12em}
      h1{font-size:clamp(30px,5vw,46px);line-height:1.08;margin:10px 0}
      .guide-hero p{font-size:17px;line-height:1.65;color:#c4d0de;max-width:760px;margin:0}
      .guide-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
      .guide-card,.glossary-card{background:#111e2d;border:1px solid #2c4056;border-radius:15px;padding:20px;min-width:0}
      .guide-card h2,.glossary-card h2{font-size:21px;margin:0 0 9px}
      .guide-card p{color:#c5d0dc;line-height:1.55;margin:8px 0}
      .guide-card ul{padding-left:20px;margin:12px 0;color:#d9e2ec}
      .guide-card li{margin:10px 0;line-height:1.5}
      .guide-card b{color:#fff}
      .takeaway{border-left:3px solid #e8bd5a;background:#1a2a3b;padding:12px 14px;border-radius:0 9px 9px 0;margin-top:15px;color:#fff;line-height:1.5}
      .guide-section-title{font-size:25px;margin:30px 0 14px}
      .glossary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .term{padding:13px 14px;border-radius:11px;background:#111e2d;border:1px solid #2c4056}
      .term b{display:block;color:#f0c35d;margin-bottom:4px}
      .term span{color:#c8d3df;line-height:1.45}
      .rule{margin-top:18px;padding:18px;border-radius:14px;background:#18283a;border:1px solid #38506a;color:#d7e2ed;line-height:1.6}
      @media(max-width:700px){.guide-grid,.glossary{grid-template-columns:1fr}.guide-shell{padding:18px 12px 60px}.guide-hero{padding:21px}.guide-top{align-items:flex-start}.guide-card{padding:17px}}
    `}</style>
    <div className="guide-wrap">
      <div className="guide-top"><Link className="guide-back" href="/">← Return to NFL Analytics</Link></div>
      <header className="guide-hero"><span className="eyebrow">NO FOOTBALL MATH DEGREE REQUIRED</span><h1>FAQ / What Does This Mean?</h1><p>This guide explains every area of the NFL analytics app in everyday language—from team records and betting results to model forecasts, saved predictions, simulations and data updates. It also explains what the model can and cannot tell you.</p></header>
      <div className="guide-grid">{sections.map(section=><section className="guide-card" key={section.title}>
        <h2>{section.icon} {section.title}</h2><p>{section.purpose}</p>
        {section.pages&&<ul>{section.pages.map(([name,description])=><li key={name}><b>{name}:</b> {description}</li>)}</ul>}
        {section.read&&<ul>{section.read.map(line=><li key={line}>{line}</li>)}</ul>}
        <div className="takeaway"><b>In simple terms:</b> {section.takeaway}</div>
      </section>)}</div>
      <h2 className="guide-section-title">The football analytics dictionary</h2>
      <div className="glossary">{glossary.map(([term,definition])=><div className="term" key={term}><b>{term}</b><span>{definition}</span></div>)}</div>
      <div className="rule"><b>Five rules for reading the app:</b><br/>1. A 75% prediction can still lose. It means the model estimates roughly 3 wins in 4 similar situations—not that this game is guaranteed.<br/>2. Always check the number of games behind a percentage. Five games is a small sample; a larger sample is more informative.<br/>3. A team winning is not the same as covering the spread. Read the market result separately from the final score.<br/>4. A historical backtest and a current forecast may use different information. The newer injury, player and weather context is not fully represented in the historical baseline.<br/>5. Saved forecasts are frozen before kickoff so the model can be graded fairly. A post-kickoff update must not rewrite what the model predicted before the game.</div>
      <p style={{textAlign:"center",color:"#8fa1b5",fontSize:13,marginTop:24}}>This guide explains the app's data and forecasts. It is not betting advice, and no prediction is guaranteed.</p>
    </div>
  </main>;
}

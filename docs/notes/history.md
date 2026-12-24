# History: how the model works

Working notes of the first author. Keep current.


STATE
 land (typed arrays per land index): comm, pop, way, realm, serve (town), serveDays, worn (salt/exhaustion), since (year first farmed)
 folk (people): techniques, lifeway, prestige, pulls{other people -> pressure}, literacy, cells/pop/centre recounted each epoch
 town: pop, people, realm, hinterland (farm people fed), trade income, order (institutions 0..1), loyalty, wall, salt, harvest, last shock (event id + kind)
 realm: towns, capital, ruler, house, spirit (solidarity), right (legitimacy), calm (stability), wealth, reach (days), overlord, pacts, grudges (with the event that caused them), wars, tradition
 war: sides, cause event, score, weariness
 life: person + natural span, planned children (light records, made persons only when needed)
 weather: precomputed world climate, eruptions; droughts as explicit episodes with an event
 town graph: links by least cost path, limited range; days cached from capitals

EPOCH (25 y)
 1 climate -> capacity per lifeway -> growth, spill-over, fronts (farmers 1 km/y, herders faster on grass)
 2 recount peoples; techniques invented / adopted along contacts of last epoch
 3 peoples: split (internal travel too long, politically divided, detached), shift (pull >= 1), absorption, extinction
 4 hinterlands (multi-source least cost), new towns
 5 trade: per good, nearest source over town graph -> flows, routes, quarters, income
 6 territory of realms = hinterlands of their towns
 7 contacts; gods carried; writing invented/borrowed/ended
 8 snapshot every 50

YEAR
 weather & disasters -> harvest per town; plague steps along links
 towns grow towards what hinterland + trade + court can feed
 realms: rulers die, succession; loyalty; crises (coup, revolt, breakup); decisions (war, marry, treaty, build, reform)
 wars: one campaign a year: battle, siege, sack/conquest; peace with terms
 sky

FEEDBACKS
 + trade -> towns -> revenue -> reach, safety -> trade     (and the same downward: systemic collapse)
 + frontier with strangers -> spirit -> conquest -> size -> no frontier -> spirit decays -> breakup
 + court -> capital grows -> luxury -> spirit decays
 - overreach: loyalty falls with days/reach -> revolt; drought + weak heir -> breakup
 + irrigation -> density -> strong river state;  - salt -> yields fall over a thousand years
 + conquest by prestigious literate people -> language shift; small elites are absorbed by the many
 + defeat, sack, erased names, broken treaties -> grudges -> next war (cause = that event)
 + big trade -> plague spreads further

BOOKKEEPING
 every event keeps causes (earlier event ids): shocks are stored on town/realm as "last shock" with id
 entity records are contract objects; simulation objects point to them (rec)

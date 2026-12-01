function start(placeId, port, url, jobId)
------------------- UTILITY FUNCTIONS --------------------------


function waitForChild(parent, childName)
	while true do
		local child = parent:findFirstChild(childName)
		if child then
			return child
		end
		parent.ChildAdded:wait()
	end
end

-----------------------------------END UTILITY FUNCTIONS -------------------------

-----------------------------------"CUSTOM" SHARED CODE----------------------------------

pcall(function() settings().Network.UseInstancePacketCache = true end)
pcall(function() settings().Network.UsePhysicsPacketCache = true end)
--pcall(function() settings()["Task Scheduler"].PriorityMethod = Enum.PriorityMethod.FIFO end)
pcall(function() settings()["Task Scheduler"].PriorityMethod = Enum.PriorityMethod.AccumulatedError end)

--settings().Network.PhysicsSend = 1 -- 1==RoundRobin
--settings().Network.PhysicsSend = Enum.PhysicsSendMethod.ErrorComputation2
settings().Network.PhysicsSend = Enum.PhysicsSendMethod.TopNErrors
settings().Network.ExperimentalPhysicsEnabled = true
settings().Network.WaitingForCharacterLogRate = 100
pcall(function() settings().Diagnostics:LegacyScriptMode() end)

-----------------------------------START GAME SHARED SCRIPT------------------------------

local assetId = placeId -- might be able to remove this now

local scriptContext = game:GetService('ScriptContext')
pcall(function() scriptContext:AddStarterScript(37801172) end)
scriptContext.ScriptsDisabled = true

game:SetPlaceID(assetId, false)
game:GetService("ChangeHistoryService"):SetEnabled(false)

-- establish this peer as the Server
local ns = game:GetService("NetworkServer")

if url~=nil then
	pcall(function() game:GetService("Players"):SetAbuseReportUrl(url .. "/AbuseReport/InGameChatHandler.ashx") end)
	pcall(function() game:GetService("ScriptInformationProvider"):SetAssetUrl(url .. "/Asset/") end)
	pcall(function() game:GetService("ContentProvider"):SetBaseUrl(url .. "/") end)
	pcall(function() game:GetService("Players"):SetChatFilterUrl(url .. "/Game/ChatFilter.ashx") end)

	game:GetService("BadgeService"):SetPlaceId(placeId)

	-- Badges, friends, groups, game passes and developer products. This backend relays every one
	-- of these to DooDooBlox (server.js, relayGameService). Without the urls the engine has
	-- nowhere to ask: AwardBadge did nothing, UserHasBadge and PlayerHasPass said false, and the
	-- player menu never offered "Send Friend Request".
	pcall(function() game:GetService("BadgeService"):SetAwardBadgeUrl(url .. "/Game/Badge/AwardBadge.ashx?UserID=%d&BadgeID=%d&PlaceID=%d") end)
	pcall(function() game:GetService("BadgeService"):SetHasBadgeUrl(url .. "/Game/Badge/HasBadge.ashx?UserID=%d&BadgeID=%d") end)
	pcall(function() game:GetService("BadgeService"):SetIsBadgeDisabledUrl(url .. "/Game/Badge/IsBadgeDisabled.ashx?BadgeID=%d&PlaceID=%d") end)

	-- A request in the player menu is a real friend request on the site; asking back (in game or
	-- on the site) makes the friendship. GetFriendsUrl tells the server who already knows whom.
	pcall(function() game:GetService("FriendService"):SetCreateFriendRequestUrl(url .. "/Game/CreateFriendRequest?requesterUserId=%d&targetUserId=%d") end)
	pcall(function() game:GetService("FriendService"):SetDeleteFriendRequestUrl(url .. "/Game/DeleteFriendRequest?requesterUserId=%d&targetUserId=%d") end)
	pcall(function() game:GetService("FriendService"):SetMakeFriendUrl(url .. "/Game/CreateFriend?firstUserId=%d&secondUserId=%d") end)
	pcall(function() game:GetService("FriendService"):SetBreakFriendUrl(url .. "/Game/BreakFriend?firstUserId=%d&secondUserId=%d") end)
	pcall(function() game:GetService("FriendService"):SetGetFriendsUrl(url .. "/Game/AreFriends?userId=%d") end)
	pcall(function() game:GetService("FriendService"):SetEnabled(true) end)

	pcall(function() game:GetService("SocialService"):SetFriendUrl(url .. "/Game/LuaWebService/HandleSocialRequest.ashx?method=IsFriendsWith&playerid=%d&userid=%d") end)
	pcall(function() game:GetService("SocialService"):SetBestFriendUrl(url .. "/Game/LuaWebService/HandleSocialRequest.ashx?method=IsBestFriendsWith&playerid=%d&userid=%d") end)
	pcall(function() game:GetService("SocialService"):SetGroupUrl(url .. "/Game/LuaWebService/HandleSocialRequest.ashx?method=IsInGroup&playerid=%d&groupid=%d") end)
	pcall(function() game:GetService("SocialService"):SetGroupRankUrl(url .. "/Game/LuaWebService/HandleSocialRequest.ashx?method=GetGroupRank&playerid=%d&groupid=%d") end)
	pcall(function() game:GetService("SocialService"):SetGroupRoleUrl(url .. "/Game/LuaWebService/HandleSocialRequest.ashx?method=GetGroupRole&playerid=%d&groupid=%d") end)

	pcall(function() game:GetService("GamePassService"):SetPlayerHasPassUrl(url .. "/Game/GamePass/GamePassHandler.ashx?Action=HasPass&UserID=%d&PassID=%d") end)
	pcall(function() game:GetService("MarketplaceService"):SetProductInfoUrl(url .. "/marketplace/productinfo?assetId=%d") end)
	pcall(function() game:GetService("MarketplaceService"):SetDevProductInfoUrl(url .. "/marketplace/productDetails?productId=%d") end)
	pcall(function() game:GetService("MarketplaceService"):SetPlayerOwnsAssetUrl(url .. "/ownership/hasasset?userId=%d&assetId=%d") end)

	game:GetService("BadgeService"):SetIsBadgeLegalUrl("")
	game:GetService("InsertService"):SetBaseSetsUrl(url .. "/Game/Tools/InsertAsset.ashx?nsets=10&type=base")
	game:GetService("InsertService"):SetUserSetsUrl(url .. "/Game/Tools/InsertAsset.ashx?nsets=20&type=user&userid=%d")
	game:GetService("InsertService"):SetCollectionUrl(url .. "/Game/Tools/InsertAsset.ashx?sid=%d")
	game:GetService("InsertService"):SetAssetUrl(url .. "/Asset/?id=%d")
	game:GetService("InsertService"):SetAssetVersionUrl(url .. "/Asset/?assetversionid=%d")
	
	pcall(function() loadfile(url .. "/Game/LoadPlaceInfo.ashx?PlaceId=" .. placeId)() end)
	
	-- pcall(function() 
	--			if access then
	--				loadfile(url .. "/Game/PlaceSpecificScript.ashx?PlaceId=" .. placeId .. "&" .. access)()
	--			end
	--		end)
end

--pcall(function() game:GetService("NetworkServer"):SetIsPlayerAuthenticationRequired(true) end)
settings().Diagnostics.LuaRamLimit = 0
--settings().Network:SetThroughputSensitivity(0.08, 0.01)
--settings().Network.SendRate = 35
--settings().Network.PhysicsSend = 0  -- 1==RoundRobin


local playerCount = 0
-- Set once the server shuts its port: the pings stop with it, so the backend no longer
-- sends players to a server that is gone (they got "ID = 17: Connection attempt failed").
local serverClosed = false

game:GetService("Players").PlayerAdded:connect(function(player)
	playerCount = playerCount + 1
	print("Player " .. player.userId .. " added (" .. playerCount .. " online)")
end)

game:GetService("Players").PlayerRemoving:connect(function(player)
	playerCount = playerCount - 1
	if playerCount < 0 then playerCount = 0 end
	print("Player " .. player.userId .. " leaving (" .. playerCount .. " online)")
	pcall(function()
		game:HttpPost(url .. "/gs/players/report",
			game:GetService("HttpService"):JSONEncode({
				jobId = jobId, placeId = placeId, userId = player.userId,
				eventType = "Leave", playerCount = playerCount,
			}), false, "application/json")
	end)
end)

if placeId~=nil and url~=nil then
	-- yield so that file load happens in the heartbeat thread
	wait()

	-- Player count reporting: join/leave events plus a periodic ping
	-- with the count, so the site can show "N players online" live.
	pcall(function()
		game:GetService("Players").PlayerAdded:connect(function(pl)
			pcall(function()
				game:HttpPost(url .. "/gs/players/report",
					game:GetService("HttpService"):JSONEncode({
						jobId = jobId, placeId = placeId, userId = pl.userId,
						eventType = "Join", playerCount = playerCount,
					}), false, "application/json")
			end)
		end)
	end)

	coroutine.wrap(function()
		while not serverClosed do
			pcall(function()
				game:HttpPost(url .. "/gs/players/report",
					game:GetService("HttpService"):JSONEncode({
						jobId = jobId, placeId = placeId, userId = 0,
						eventType = "Ping", playerCount = playerCount,
					}), false, "application/json")
			end)
			wait(10)
		end
	end)()
	
	-- load the game
	-- The place file is the game backend's places dir, not the catalogue's
	-- asset namespace: /asset/?id=N answered with item N (or nothing) and
	-- every game came up as the empty baseplate.
	game:Load(url .. "/game/placefile.ashx?placeId=" .. placeId)
end

-- Now start the connection

-- Shut the server down when nobody has been on it for 20 seconds: an idle
-- loaded place holds an RCC process and its game port for nothing. Runs as a
-- coroutine AFTER ScriptsDisabled is cleared - a delay() scheduled earlier
-- never fires with scripts disabled.
ns:Start(port) 


scriptContext:SetTimeout(10)
scriptContext.ScriptsDisabled = false


-- Shut the server down when nobody has been on it for 20 seconds: an idle
-- loaded place holds an RCC process and its game port for nothing. Created
-- AFTER ScriptsDisabled is cleared - threads scheduled while scripts are
-- disabled never resume on this engine.
local emptyFor = 0
local everJoined = false

game:GetService("Players").PlayerAdded:connect(function(player)
	everJoined = true
	emptyFor = 0
end)

coroutine.wrap(function()
	print("[gs] empty-shutdown watcher started")
	while true do
		wait(5)
		if playerCount == 0 then
			emptyFor = emptyFor + 5
			-- A server that never saw a player gets 90 seconds to be joined
			-- (the click-through from the Play dialog takes a moment); one
			-- whose players all left closes 20 seconds after the last one.
			local limit = everJoined and 20 or 90
			if emptyFor >= limit then
				print("[gs] shutting down: empty for " .. emptyFor .. "s")
				-- game:BindToClose functions (saving etc.) get up to 30 seconds, as on
				-- Roblox. Older RCC builds have no RunBindToCloseCallbacks: pcall skips it.
				local closeDone = false
				Spawn(function()
					local ok, count = pcall(function() return game:RunBindToCloseCallbacks() end)
					if ok and count and count > 0 then print("[gs] BindToClose: " .. count .. " function(s) finished") end
					closeDone = true
				end)
				local waited = 0
				while not closeDone and waited < 30 do
					wait(0.5)
					waited = waited + 0.5
				end
				if not closeDone then print("[gs] BindToClose: gave up after 30s") end
				serverClosed = true
				pcall(function()
					game:HttpPost(url .. "/gs/players/report",
						game:GetService("HttpService"):JSONEncode({
							jobId = jobId, placeId = placeId, userId = 0,
							eventType = "Close", playerCount = 0,
						}), false, "application/json")
				end)
				pcall(function() ns:Stop() end)
				return
			end
		else
			emptyFor = 0
		end
	end
end)()



------------------------------END START GAME SHARED SCRIPT--------------------------



-- StartGame -- 
game:GetService("RunService"):Run()


end


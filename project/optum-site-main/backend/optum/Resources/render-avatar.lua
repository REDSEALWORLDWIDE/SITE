-- A player's full-body picture, drawn by an RCC (Services/Avatars.cs, through Arbiter.RenderAsync).
-- {{...}} are filled in by the backend. Returns the PNG as base64 (ThumbnailGenerator:Click).
local baseUrl = "{{BaseUrl}}"
pcall(function() game:GetService("ContentProvider"):SetBaseUrl(baseUrl .. "/") end)
game:GetService("ScriptContext").ScriptsDisabled = true

local Player = game.Players:CreateLocalPlayer({{UserId}})
Player.CharacterAppearance = baseUrl .. "/Asset/CharacterFetch.ashx?userId={{UserId}}"
Player:LoadCharacter(false)
local Character = Player.Character

-- The body colours, set directly as well: CharacterAppearance loads them a moment later.
local colors = {
	["Head"] = {{HeadColor}}, ["Torso"] = {{TorsoColor}},
	["Left Arm"] = {{LeftArmColor}}, ["Right Arm"] = {{RightArmColor}},
	["Left Leg"] = {{LeftLegColor}}, ["Right Leg"] = {{RightLegColor}},
}
for name, id in pairs(colors) do
	local limb = Character:FindFirstChild(name)
	if limb then limb.BrickColor = BrickColor.new(id) end
end

return game:GetService("ThumbnailGenerator"):Click("PNG", {{X}}, {{Y}}, true)

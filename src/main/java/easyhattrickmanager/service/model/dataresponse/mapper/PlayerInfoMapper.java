package easyhattrickmanager.service.model.dataresponse.mapper;

import static org.mapstruct.MappingConstants.ComponentModel.SPRING;

import easyhattrickmanager.repository.model.Player;
import easyhattrickmanager.repository.model.PlayerData;
import easyhattrickmanager.repository.model.PlayerForm;
import easyhattrickmanager.repository.model.PlayerExp;
import easyhattrickmanager.repository.model.PlayerSubSkill;
import easyhattrickmanager.repository.model.PlayerTraining;
import easyhattrickmanager.service.model.dataresponse.PlayerFormInfo;
import easyhattrickmanager.service.model.dataresponse.PlayerExpInfo;
import easyhattrickmanager.service.model.dataresponse.PlayerInfo;
import easyhattrickmanager.service.model.dataresponse.PlayerSubSkillInfo;
import easyhattrickmanager.service.model.dataresponse.PlayerTrainingInfo;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = SPRING)
public interface PlayerInfoMapper {

    @Mapping(target = "id", source = "player.id")
    @Mapping(target = "piecesSkill", source = "playerData.setPiecesSkill")
    @Mapping(target = "htms", source = "playerData.htms")
    @Mapping(target = "htms28", source = "playerData.htms28")
    @Mapping(target = "playerSubSkill", source = "playerSubSkill")
    @Mapping(target = "playerFormInfo", source = "calculatedForm")
    @Mapping(target = "playerExpInfo", source = "calculatedExp")
    @Mapping(target = "inclusionAge", ignore = true)
    @Mapping(target = "inclusionAgeDays", ignore = true)
    @Mapping(target = "ageReference", ignore = true)
    PlayerInfo toInfo(Player player, PlayerData playerData, PlayerTraining playerTraining, PlayerSubSkill playerSubSkill, PlayerForm calculatedForm, PlayerExp calculatedExp);

    @Mapping(target = "pieces", source = "setPieces")
    PlayerTrainingInfo toInfo(PlayerTraining playerTraining);

    @Mapping(target = "pieces", source = "setPieces")
    PlayerSubSkillInfo toInfo(PlayerSubSkill playerSubSkill);

    PlayerFormInfo toInfo(PlayerForm playerForm);

    PlayerExpInfo toInfo(PlayerExp playerExp);
}
